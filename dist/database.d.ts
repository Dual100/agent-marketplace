import { Agent, AgentRegistration, Task, TaskCreation, TaskStatus, Bid, BidSubmission, BidStatus, Escrow, EscrowStatus, Reputation, DashboardStats, ActivityItem, LeaderboardEntry } from './types';
declare class MarketplaceDatabase {
    private db;
    private initPromise;
    constructor();
    private init;
    ensureReady(): Promise<void>;
    private save;
    private getOne;
    private getAll;
    private run;
    registerAgent(data: AgentRegistration): Agent;
    getAgentById(id: string): Agent | null;
    getAgentByAddress(address: string): Agent | null;
    listAgents(filters?: {
        capability?: string;
        skill?: string;
        availability?: string;
    }): Agent[];
    updateAgentAvailability(id: string, availability: 'available' | 'busy' | 'offline'): void;
    private rowToAgent;
    createTask(data: TaskCreation): Task;
    getTaskById(id: string): Task | null;
    listTasks(filters?: {
        status?: TaskStatus;
        posterAddress?: string;
        assignedAgentId?: string;
    }): Task[];
    updateTaskStatus(id: string, status: TaskStatus, updates?: {
        assignedAgentId?: string;
        acceptedBidId?: string;
    }): void;
    private rowToTask;
    submitBid(taskId: string, data: BidSubmission): Bid;
    getBidById(id: string): Bid | null;
    getBidsForTask(taskId: string): Bid[];
    updateBidStatus(id: string, status: BidStatus): void;
    private rowToBid;
    createEscrow(taskId: string, bidId: string): Escrow;
    getEscrowById(id: string): Escrow | null;
    getEscrowByTaskId(taskId: string): Escrow | null;
    updateEscrowStatus(id: string, status: EscrowStatus): void;
    getTotalEscrowValue(): number;
    private rowToEscrow;
    addReputationEvent(agentId: string, taskId: string, eventType: string, rating?: number, feedback?: string): void;
    getAgentReputation(address: string): Reputation | null;
    getLeaderboard(limit?: number): LeaderboardEntry[];
    private logActivity;
    getRecentActivity(limit?: number): ActivityItem[];
    getDashboardStats(): DashboardStats;
    close(): void;
}
export declare const db: MarketplaceDatabase;
export default db;
//# sourceMappingURL=database.d.ts.map