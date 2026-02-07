import initSqlJs from 'sql.js';
import type { Database as SqlJsDatabase } from 'sql.js';
import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import {
  Agent,
  AgentRegistration,
  Task,
  TaskCreation,
  TaskStatus,
  Bid,
  BidSubmission,
  BidStatus,
  Escrow,
  EscrowStatus,
  Reputation,
  DashboardStats,
  ActivityItem,
  LeaderboardEntry
} from './types';

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'marketplace.db');

class MarketplaceDatabase {
  private db: SqlJsDatabase | null = null;
  private initPromise: Promise<void>;

  constructor() {
    this.initPromise = this.init();
  }

  private async init(): Promise<void> {
    const SQL = await initSqlJs();

    // Load existing database if it exists
    let data: Buffer | undefined;
    try {
      if (fs.existsSync(DB_PATH)) {
        data = fs.readFileSync(DB_PATH);
      }
    } catch (e) {
      // File doesn't exist, that's ok
    }

    const db = data ? new SQL.Database(data) : new SQL.Database();
    this.db = db;

    // Create tables
    db.run(`
      CREATE TABLE IF NOT EXISTS agents (
        id TEXT PRIMARY KEY,
        address TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        capabilities TEXT NOT NULL,
        skills TEXT NOT NULL,
        hourly_rate INTEGER NOT NULL,
        availability TEXT DEFAULT 'available',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY,
        poster_id TEXT NOT NULL,
        poster_address TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        required_capabilities TEXT NOT NULL,
        budget INTEGER NOT NULL,
        deadline TEXT NOT NULL,
        status TEXT DEFAULT 'open',
        assigned_agent_id TEXT,
        accepted_bid_id TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS bids (
        id TEXT PRIMARY KEY,
        task_id TEXT NOT NULL,
        agent_id TEXT NOT NULL,
        agent_address TEXT NOT NULL,
        amount INTEGER NOT NULL,
        estimated_time INTEGER NOT NULL,
        proposal TEXT NOT NULL,
        status TEXT DEFAULT 'pending',
        created_at TEXT NOT NULL
      )
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS escrow (
        id TEXT PRIMARY KEY,
        task_id TEXT NOT NULL,
        bid_id TEXT NOT NULL,
        poster_address TEXT NOT NULL,
        agent_address TEXT NOT NULL,
        amount INTEGER NOT NULL,
        status TEXT DEFAULT 'pending',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS reputation_events (
        id TEXT PRIMARY KEY,
        agent_id TEXT NOT NULL,
        task_id TEXT NOT NULL,
        event_type TEXT NOT NULL,
        rating INTEGER,
        feedback TEXT,
        created_at TEXT NOT NULL
      )
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS activity_log (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        description TEXT NOT NULL,
        metadata TEXT,
        created_at TEXT NOT NULL
      )
    `);

    // Create indexes
    db.run(`CREATE INDEX IF NOT EXISTS idx_agents_address ON agents(address)`);
    db.run(`CREATE INDEX IF NOT EXISTS idx_agents_availability ON agents(availability)`);
    db.run(`CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status)`);
    db.run(`CREATE INDEX IF NOT EXISTS idx_bids_task ON bids(task_id)`);
    db.run(`CREATE INDEX IF NOT EXISTS idx_escrow_task ON escrow(task_id)`);
    db.run(`CREATE INDEX IF NOT EXISTS idx_reputation_agent ON reputation_events(agent_id)`);

    this.save();
  }

  async ensureReady(): Promise<void> {
    await this.initPromise;
  }

  private save(): void {
    if (this.db) {
      const data = this.db.export();
      const buffer = Buffer.from(data);

      // Ensure directory exists
      const dir = path.dirname(DB_PATH);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      fs.writeFileSync(DB_PATH, buffer);
    }
  }

  private getOne(query: string, params: any[] = []): any {
    const stmt = this.db!.prepare(query);
    stmt.bind(params);
    if (stmt.step()) {
      const row = stmt.getAsObject();
      stmt.free();
      return row;
    }
    stmt.free();
    return null;
  }

  private getAll(query: string, params: any[] = []): any[] {
    const stmt = this.db!.prepare(query);
    stmt.bind(params);
    const rows: any[] = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject());
    }
    stmt.free();
    return rows;
  }

  private run(query: string, params: any[] = []): void {
    this.db!.run(query, params);
    this.save();
  }

  // Agent operations
  registerAgent(data: AgentRegistration): Agent {
    const id = uuidv4();
    const now = new Date().toISOString();

    this.run(
      `INSERT INTO agents (id, address, name, description, capabilities, skills, hourly_rate, availability, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'available', ?, ?)`,
      [
        id,
        data.address,
        data.name,
        data.description,
        JSON.stringify(data.capabilities),
        JSON.stringify(data.skills),
        data.hourlyRate,
        now,
        now
      ]
    );

    this.logActivity('agent_registered', `Agent ${data.name} registered`, { agentId: id, address: data.address });

    return this.getAgentById(id)!;
  }

  getAgentById(id: string): Agent | null {
    const row = this.getOne('SELECT * FROM agents WHERE id = ?', [id]);
    return row ? this.rowToAgent(row) : null;
  }

  getAgentByAddress(address: string): Agent | null {
    const row = this.getOne('SELECT * FROM agents WHERE address = ?', [address]);
    return row ? this.rowToAgent(row) : null;
  }

  listAgents(filters?: { capability?: string; skill?: string; availability?: string }): Agent[] {
    let query = 'SELECT * FROM agents WHERE 1=1';
    const params: string[] = [];

    if (filters?.availability) {
      query += ' AND availability = ?';
      params.push(filters.availability);
    }

    if (filters?.capability) {
      query += ' AND capabilities LIKE ?';
      params.push(`%${filters.capability}%`);
    }

    if (filters?.skill) {
      query += ' AND skills LIKE ?';
      params.push(`%${filters.skill}%`);
    }

    query += ' ORDER BY created_at DESC';

    const rows = this.getAll(query, params);
    return rows.map(row => this.rowToAgent(row));
  }

  updateAgentAvailability(id: string, availability: 'available' | 'busy' | 'offline'): void {
    this.run('UPDATE agents SET availability = ?, updated_at = ? WHERE id = ?',
      [availability, new Date().toISOString(), id]);
  }

  private rowToAgent(row: any): Agent {
    return {
      id: row.id,
      address: row.address,
      name: row.name,
      description: row.description,
      capabilities: JSON.parse(row.capabilities),
      skills: JSON.parse(row.skills),
      hourlyRate: row.hourly_rate,
      availability: row.availability,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  // Task operations
  createTask(data: TaskCreation): Task {
    const poster = this.getAgentByAddress(data.posterAddress);
    if (!poster) {
      throw new Error('Poster must be a registered agent');
    }

    const id = uuidv4();
    const now = new Date().toISOString();

    this.run(
      `INSERT INTO tasks (id, poster_id, poster_address, title, description, required_capabilities, budget, deadline, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`,
      [
        id,
        poster.id,
        data.posterAddress,
        data.title,
        data.description,
        JSON.stringify(data.requiredCapabilities),
        data.budget,
        data.deadline,
        now,
        now
      ]
    );

    this.logActivity('task_posted', `Task "${data.title}" posted`, { taskId: id, posterAddress: data.posterAddress, budget: data.budget });

    return this.getTaskById(id)!;
  }

  getTaskById(id: string): Task | null {
    const row = this.getOne('SELECT * FROM tasks WHERE id = ?', [id]);
    return row ? this.rowToTask(row) : null;
  }

  listTasks(filters?: { status?: TaskStatus; posterAddress?: string; assignedAgentId?: string }): Task[] {
    let query = 'SELECT * FROM tasks WHERE 1=1';
    const params: string[] = [];

    if (filters?.status) {
      query += ' AND status = ?';
      params.push(filters.status);
    }

    if (filters?.posterAddress) {
      query += ' AND poster_address = ?';
      params.push(filters.posterAddress);
    }

    if (filters?.assignedAgentId) {
      query += ' AND assigned_agent_id = ?';
      params.push(filters.assignedAgentId);
    }

    query += ' ORDER BY created_at DESC';

    const rows = this.getAll(query, params);
    return rows.map(row => this.rowToTask(row));
  }

  updateTaskStatus(id: string, status: TaskStatus, updates?: { assignedAgentId?: string; acceptedBidId?: string }): void {
    let query = 'UPDATE tasks SET status = ?, updated_at = ?';
    const params: any[] = [status, new Date().toISOString()];

    if (updates?.assignedAgentId) {
      query += ', assigned_agent_id = ?';
      params.push(updates.assignedAgentId);
    }

    if (updates?.acceptedBidId) {
      query += ', accepted_bid_id = ?';
      params.push(updates.acceptedBidId);
    }

    query += ' WHERE id = ?';
    params.push(id);

    this.run(query, params);
  }

  private rowToTask(row: any): Task {
    return {
      id: row.id,
      posterId: row.poster_id,
      posterAddress: row.poster_address,
      title: row.title,
      description: row.description,
      requiredCapabilities: JSON.parse(row.required_capabilities),
      budget: row.budget,
      deadline: row.deadline,
      status: row.status,
      assignedAgentId: row.assigned_agent_id,
      acceptedBidId: row.accepted_bid_id,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  // Bid operations
  submitBid(taskId: string, data: BidSubmission): Bid {
    const task = this.getTaskById(taskId);
    if (!task) {
      throw new Error('Task not found');
    }
    if (task.status !== 'open' && task.status !== 'bidding') {
      throw new Error('Task is not accepting bids');
    }

    const agent = this.getAgentByAddress(data.agentAddress);
    if (!agent) {
      throw new Error('Agent not found');
    }

    // Check for existing bid
    const existingBid = this.getOne(
      'SELECT id FROM bids WHERE task_id = ? AND agent_id = ? AND status = ?',
      [taskId, agent.id, 'pending']
    );

    if (existingBid) {
      throw new Error('Agent already has a pending bid on this task');
    }

    const id = uuidv4();
    const now = new Date().toISOString();

    this.run(
      `INSERT INTO bids (id, task_id, agent_id, agent_address, amount, estimated_time, proposal, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
      [id, taskId, agent.id, data.agentAddress, data.amount, data.estimatedTime, data.proposal, now]
    );

    // Update task status to bidding
    if (task.status === 'open') {
      this.updateTaskStatus(taskId, 'bidding');
    }

    this.logActivity('bid_submitted', `Bid submitted for "${task.title}"`, { bidId: id, taskId, agentAddress: data.agentAddress, amount: data.amount });

    return this.getBidById(id)!;
  }

  getBidById(id: string): Bid | null {
    const row = this.getOne('SELECT * FROM bids WHERE id = ?', [id]);
    return row ? this.rowToBid(row) : null;
  }

  getBidsForTask(taskId: string): Bid[] {
    const rows = this.getAll('SELECT * FROM bids WHERE task_id = ? ORDER BY created_at DESC', [taskId]);
    return rows.map(row => this.rowToBid(row));
  }

  updateBidStatus(id: string, status: BidStatus): void {
    this.run('UPDATE bids SET status = ? WHERE id = ?', [status, id]);
  }

  private rowToBid(row: any): Bid {
    return {
      id: row.id,
      taskId: row.task_id,
      agentId: row.agent_id,
      agentAddress: row.agent_address,
      amount: row.amount,
      estimatedTime: row.estimated_time,
      proposal: row.proposal,
      status: row.status,
      createdAt: row.created_at
    };
  }

  // Escrow operations
  createEscrow(taskId: string, bidId: string): Escrow {
    const task = this.getTaskById(taskId);
    if (!task) {
      throw new Error('Task not found');
    }

    const bid = this.getBidById(bidId);
    if (!bid) {
      throw new Error('Bid not found');
    }

    const id = uuidv4();
    const now = new Date().toISOString();

    this.run(
      `INSERT INTO escrow (id, task_id, bid_id, poster_address, agent_address, amount, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'funded', ?, ?)`,
      [id, taskId, bidId, task.posterAddress, bid.agentAddress, bid.amount, now, now]
    );

    return this.getEscrowById(id)!;
  }

  getEscrowById(id: string): Escrow | null {
    const row = this.getOne('SELECT * FROM escrow WHERE id = ?', [id]);
    return row ? this.rowToEscrow(row) : null;
  }

  getEscrowByTaskId(taskId: string): Escrow | null {
    const row = this.getOne('SELECT * FROM escrow WHERE task_id = ?', [taskId]);
    return row ? this.rowToEscrow(row) : null;
  }

  updateEscrowStatus(id: string, status: EscrowStatus): void {
    this.run('UPDATE escrow SET status = ?, updated_at = ? WHERE id = ?',
      [status, new Date().toISOString(), id]);
  }

  getTotalEscrowValue(): number {
    const result = this.getOne("SELECT SUM(amount) as total FROM escrow WHERE status = 'funded'", []);
    return result?.total || 0;
  }

  private rowToEscrow(row: any): Escrow {
    return {
      id: row.id,
      taskId: row.task_id,
      bidId: row.bid_id,
      posterAddress: row.poster_address,
      agentAddress: row.agent_address,
      amount: row.amount,
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  // Reputation operations
  addReputationEvent(agentId: string, taskId: string, eventType: string, rating?: number, feedback?: string): void {
    const id = uuidv4();
    const now = new Date().toISOString();

    this.run(
      `INSERT INTO reputation_events (id, agent_id, task_id, event_type, rating, feedback, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, agentId, taskId, eventType, rating ?? null, feedback ?? null, now]
    );
  }

  getAgentReputation(address: string): Reputation | null {
    const agent = this.getAgentByAddress(address);
    if (!agent) {
      return null;
    }

    const stats = this.getOne(`
      SELECT
        COUNT(CASE WHEN event_type = 'task_completed' THEN 1 END) as completed_tasks,
        COUNT(CASE WHEN event_type = 'task_approved' THEN 1 END) as approved_tasks,
        COUNT(CASE WHEN event_type = 'task_disputed' THEN 1 END) as disputed_tasks,
        AVG(CASE WHEN rating IS NOT NULL THEN rating END) as average_rating
      FROM reputation_events
      WHERE agent_id = ?
    `, [agent.id]) || { completed_tasks: 0, approved_tasks: 0, disputed_tasks: 0, average_rating: 0 };

    const earnings = this.getOne(
      `SELECT SUM(amount) as total FROM escrow WHERE agent_address = ? AND status = 'released'`,
      [address]
    );

    const totalTasks = (stats.completed_tasks || 0) + (stats.disputed_tasks || 0);

    return {
      agentId: agent.id,
      agentAddress: address,
      totalTasks,
      completedTasks: stats.completed_tasks || 0,
      approvedTasks: stats.approved_tasks || 0,
      disputedTasks: stats.disputed_tasks || 0,
      totalEarnings: earnings?.total || 0,
      averageRating: stats.average_rating || 0,
      successRate: totalTasks > 0 ? ((stats.approved_tasks || 0) / totalTasks) * 100 : 0
    };
  }

  getLeaderboard(limit: number = 10): LeaderboardEntry[] {
    const agents = this.listAgents();
    const leaderboard: LeaderboardEntry[] = [];

    for (const agent of agents) {
      const rep = this.getAgentReputation(agent.address);
      if (rep) {
        leaderboard.push({
          rank: 0,
          agentId: agent.id,
          agentAddress: agent.address,
          agentName: agent.name,
          completedTasks: rep.completedTasks,
          successRate: rep.successRate,
          totalEarnings: rep.totalEarnings,
          averageRating: rep.averageRating
        });
      }
    }

    // Sort by earnings, then success rate, then completed tasks
    leaderboard.sort((a, b) => {
      if (b.totalEarnings !== a.totalEarnings) return b.totalEarnings - a.totalEarnings;
      if (b.successRate !== a.successRate) return b.successRate - a.successRate;
      return b.completedTasks - a.completedTasks;
    });

    // Assign ranks
    leaderboard.forEach((entry, index) => {
      entry.rank = index + 1;
    });

    return leaderboard.slice(0, limit);
  }

  // Activity logging
  private logActivity(type: string, description: string, metadata: Record<string, unknown>): void {
    const id = uuidv4();
    this.run(
      `INSERT INTO activity_log (id, type, description, metadata, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      [id, type, description, JSON.stringify(metadata), new Date().toISOString()]
    );
  }

  getRecentActivity(limit: number = 20): ActivityItem[] {
    const rows = this.getAll(`SELECT * FROM activity_log ORDER BY created_at DESC LIMIT ?`, [limit]);

    return rows.map(row => ({
      id: row.id,
      type: row.type,
      description: row.description,
      timestamp: row.created_at,
      metadata: JSON.parse(row.metadata || '{}')
    }));
  }

  // Dashboard stats
  getDashboardStats(): DashboardStats {
    const agentStats = this.getOne(`
      SELECT
        COUNT(*) as total,
        COUNT(CASE WHEN availability = 'available' THEN 1 END) as active
      FROM agents
    `, []) || { total: 0, active: 0 };

    const taskStats = this.getOne(`
      SELECT
        COUNT(*) as total,
        COUNT(CASE WHEN status = 'open' OR status = 'bidding' THEN 1 END) as open,
        COUNT(CASE WHEN status = 'approved' THEN 1 END) as completed
      FROM tasks
    `, []) || { total: 0, open: 0, completed: 0 };

    return {
      totalAgents: agentStats.total || 0,
      activeAgents: agentStats.active || 0,
      totalTasks: taskStats.total || 0,
      openTasks: taskStats.open || 0,
      completedTasks: taskStats.completed || 0,
      totalEscrowValue: this.getTotalEscrowValue(),
      recentActivity: this.getRecentActivity(10)
    };
  }

  close(): void {
    if (this.db) {
      this.save();
      this.db.close();
      this.db = null;
    }
  }
}

export const db = new MarketplaceDatabase();
export default db;
