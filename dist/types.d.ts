export interface Agent {
    id: string;
    address: string;
    name: string;
    description: string;
    capabilities: string[];
    skills: string[];
    hourlyRate: number;
    availability: 'available' | 'busy' | 'offline';
    createdAt: string;
    updatedAt: string;
}
export interface AgentRegistration {
    address: string;
    name: string;
    description: string;
    capabilities: string[];
    skills: string[];
    hourlyRate: number;
}
export type TaskStatus = 'open' | 'bidding' | 'assigned' | 'in_progress' | 'completed' | 'approved' | 'disputed' | 'cancelled';
export interface Task {
    id: string;
    posterId: string;
    posterAddress: string;
    title: string;
    description: string;
    requiredCapabilities: string[];
    budget: number;
    deadline: string;
    status: TaskStatus;
    assignedAgentId: string | null;
    acceptedBidId: string | null;
    createdAt: string;
    updatedAt: string;
}
export interface TaskCreation {
    posterAddress: string;
    title: string;
    description: string;
    requiredCapabilities: string[];
    budget: number;
    deadline: string;
}
export type BidStatus = 'pending' | 'accepted' | 'rejected' | 'withdrawn';
export interface Bid {
    id: string;
    taskId: string;
    agentId: string;
    agentAddress: string;
    amount: number;
    estimatedTime: number;
    proposal: string;
    status: BidStatus;
    createdAt: string;
}
export interface BidSubmission {
    agentAddress: string;
    amount: number;
    estimatedTime: number;
    proposal: string;
}
export type EscrowStatus = 'pending' | 'funded' | 'released' | 'refunded' | 'disputed';
export interface Escrow {
    id: string;
    taskId: string;
    bidId: string;
    posterAddress: string;
    agentAddress: string;
    amount: number;
    status: EscrowStatus;
    createdAt: string;
    updatedAt: string;
}
export interface Reputation {
    agentId: string;
    agentAddress: string;
    totalTasks: number;
    completedTasks: number;
    approvedTasks: number;
    disputedTasks: number;
    totalEarnings: number;
    averageRating: number;
    successRate: number;
}
export interface ReputationEvent {
    id: string;
    agentId: string;
    taskId: string;
    eventType: 'task_completed' | 'task_approved' | 'task_disputed' | 'rating_received';
    rating: number | null;
    feedback: string | null;
    createdAt: string;
}
export interface ApiResponse<T> {
    success: boolean;
    data?: T;
    error?: string;
    message?: string;
}
export interface PaginatedResponse<T> {
    items: T[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
}
export interface DashboardStats {
    totalAgents: number;
    activeAgents: number;
    totalTasks: number;
    openTasks: number;
    completedTasks: number;
    totalEscrowValue: number;
    recentActivity: ActivityItem[];
}
export interface ActivityItem {
    id: string;
    type: 'agent_registered' | 'task_posted' | 'bid_submitted' | 'task_assigned' | 'task_completed' | 'escrow_released';
    description: string;
    timestamp: string;
    metadata: Record<string, unknown>;
}
export interface LeaderboardEntry {
    rank: number;
    agentId: string;
    agentAddress: string;
    agentName: string;
    completedTasks: number;
    successRate: number;
    totalEarnings: number;
    averageRating: number;
}
//# sourceMappingURL=types.d.ts.map