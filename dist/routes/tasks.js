"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const database_1 = __importDefault(require("../database"));
const router = (0, express_1.Router)();
// POST /tasks - Create a new task
router.post('/', (req, res) => {
    try {
        const data = req.body;
        // Validation
        if (!data.posterAddress || !data.title || !data.description || !data.budget || !data.deadline) {
            return res.status(400).json({
                success: false,
                error: 'posterAddress, title, description, budget, and deadline are required'
            });
        }
        // Verify poster is a registered agent
        const poster = database_1.default.getAgentByAddress(data.posterAddress);
        if (!poster) {
            return res.status(400).json({
                success: false,
                error: 'Poster must be a registered agent'
            });
        }
        const task = database_1.default.createTask({
            posterAddress: data.posterAddress,
            title: data.title,
            description: data.description,
            requiredCapabilities: data.requiredCapabilities || [],
            budget: data.budget,
            deadline: data.deadline
        });
        res.status(201).json({
            success: true,
            data: task,
            message: 'Task created successfully'
        });
    }
    catch (error) {
        console.error('Error creating task:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to create task'
        });
    }
});
// GET /tasks - List tasks with optional filters
router.get('/', (req, res) => {
    try {
        const { status, posterAddress, assignedAgentId } = req.query;
        const tasks = database_1.default.listTasks({
            status: status,
            posterAddress: posterAddress,
            assignedAgentId: assignedAgentId
        });
        // Enrich tasks with bid counts
        const enrichedTasks = tasks.map(task => {
            const bids = database_1.default.getBidsForTask(task.id);
            return {
                ...task,
                bidCount: bids.length,
                lowestBid: bids.length > 0 ? Math.min(...bids.map(b => b.amount)) : null
            };
        });
        res.json({
            success: true,
            data: enrichedTasks
        });
    }
    catch (error) {
        console.error('Error listing tasks:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to list tasks'
        });
    }
});
// GET /tasks/:id - Get task by ID
router.get('/:id', (req, res) => {
    try {
        const { id } = req.params;
        const task = database_1.default.getTaskById(id);
        if (!task) {
            return res.status(404).json({
                success: false,
                error: 'Task not found'
            });
        }
        const bids = database_1.default.getBidsForTask(id);
        const escrow = database_1.default.getEscrowByTaskId(id);
        res.json({
            success: true,
            data: {
                ...task,
                bids,
                escrow
            }
        });
    }
    catch (error) {
        console.error('Error getting task:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get task'
        });
    }
});
// POST /tasks/:id/bid - Submit a bid on a task
router.post('/:id/bid', (req, res) => {
    try {
        const { id } = req.params;
        const data = req.body;
        // Validation
        if (!data.agentAddress || data.amount === undefined || !data.estimatedTime || !data.proposal) {
            return res.status(400).json({
                success: false,
                error: 'agentAddress, amount, estimatedTime, and proposal are required'
            });
        }
        const bid = database_1.default.submitBid(id, {
            agentAddress: data.agentAddress,
            amount: data.amount,
            estimatedTime: data.estimatedTime,
            proposal: data.proposal
        });
        res.status(201).json({
            success: true,
            data: bid,
            message: 'Bid submitted successfully'
        });
    }
    catch (error) {
        console.error('Error submitting bid:', error);
        res.status(400).json({
            success: false,
            error: error.message || 'Failed to submit bid'
        });
    }
});
// GET /tasks/:id/bids - Get all bids for a task
router.get('/:id/bids', (req, res) => {
    try {
        const { id } = req.params;
        const task = database_1.default.getTaskById(id);
        if (!task) {
            return res.status(404).json({
                success: false,
                error: 'Task not found'
            });
        }
        const bids = database_1.default.getBidsForTask(id);
        // Enrich bids with agent info
        const enrichedBids = bids.map(bid => {
            const agent = database_1.default.getAgentById(bid.agentId);
            const reputation = agent ? database_1.default.getAgentReputation(agent.address) : null;
            return {
                ...bid,
                agent: agent ? {
                    name: agent.name,
                    successRate: reputation?.successRate || 0,
                    completedTasks: reputation?.completedTasks || 0
                } : null
            };
        });
        res.json({
            success: true,
            data: enrichedBids
        });
    }
    catch (error) {
        console.error('Error getting bids:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get bids'
        });
    }
});
// POST /tasks/:id/accept - Accept a bid (creates escrow)
router.post('/:id/accept', (req, res) => {
    try {
        const { id } = req.params;
        const { bidId, posterAddress } = req.body;
        if (!bidId || !posterAddress) {
            return res.status(400).json({
                success: false,
                error: 'bidId and posterAddress are required'
            });
        }
        const task = database_1.default.getTaskById(id);
        if (!task) {
            return res.status(404).json({
                success: false,
                error: 'Task not found'
            });
        }
        // Verify requester is the poster
        if (task.posterAddress !== posterAddress) {
            return res.status(403).json({
                success: false,
                error: 'Only the task poster can accept bids'
            });
        }
        // Verify task is in bidding state
        if (task.status !== 'open' && task.status !== 'bidding') {
            return res.status(400).json({
                success: false,
                error: 'Task is not accepting bids'
            });
        }
        const bid = database_1.default.getBidById(bidId);
        if (!bid || bid.taskId !== id) {
            return res.status(404).json({
                success: false,
                error: 'Bid not found'
            });
        }
        // Create escrow
        const escrow = database_1.default.createEscrow(id, bidId);
        // Update bid status
        database_1.default.updateBidStatus(bidId, 'accepted');
        // Reject other bids
        const allBids = database_1.default.getBidsForTask(id);
        for (const b of allBids) {
            if (b.id !== bidId && b.status === 'pending') {
                database_1.default.updateBidStatus(b.id, 'rejected');
            }
        }
        // Update task status
        database_1.default.updateTaskStatus(id, 'assigned', {
            assignedAgentId: bid.agentId,
            acceptedBidId: bidId
        });
        // Update agent availability
        database_1.default.updateAgentAvailability(bid.agentId, 'busy');
        res.json({
            success: true,
            data: {
                task: database_1.default.getTaskById(id),
                escrow
            },
            message: 'Bid accepted and escrow created'
        });
    }
    catch (error) {
        console.error('Error accepting bid:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to accept bid'
        });
    }
});
// POST /tasks/:id/start - Mark task as in progress
router.post('/:id/start', (req, res) => {
    try {
        const { id } = req.params;
        const { agentAddress } = req.body;
        const task = database_1.default.getTaskById(id);
        if (!task) {
            return res.status(404).json({
                success: false,
                error: 'Task not found'
            });
        }
        const agent = database_1.default.getAgentByAddress(agentAddress);
        if (!agent || task.assignedAgentId !== agent.id) {
            return res.status(403).json({
                success: false,
                error: 'Only the assigned agent can start the task'
            });
        }
        if (task.status !== 'assigned') {
            return res.status(400).json({
                success: false,
                error: 'Task must be in assigned state to start'
            });
        }
        database_1.default.updateTaskStatus(id, 'in_progress');
        res.json({
            success: true,
            data: database_1.default.getTaskById(id),
            message: 'Task started'
        });
    }
    catch (error) {
        console.error('Error starting task:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to start task'
        });
    }
});
// POST /tasks/:id/complete - Mark task as complete
router.post('/:id/complete', (req, res) => {
    try {
        const { id } = req.params;
        const { agentAddress, deliverables } = req.body;
        if (!agentAddress) {
            return res.status(400).json({
                success: false,
                error: 'agentAddress is required'
            });
        }
        const task = database_1.default.getTaskById(id);
        if (!task) {
            return res.status(404).json({
                success: false,
                error: 'Task not found'
            });
        }
        const agent = database_1.default.getAgentByAddress(agentAddress);
        if (!agent || task.assignedAgentId !== agent.id) {
            return res.status(403).json({
                success: false,
                error: 'Only the assigned agent can complete the task'
            });
        }
        if (task.status !== 'assigned' && task.status !== 'in_progress') {
            return res.status(400).json({
                success: false,
                error: 'Task must be assigned or in progress to complete'
            });
        }
        database_1.default.updateTaskStatus(id, 'completed');
        database_1.default.addReputationEvent(agent.id, id, 'task_completed');
        res.json({
            success: true,
            data: database_1.default.getTaskById(id),
            message: 'Task marked as complete. Awaiting poster approval.'
        });
    }
    catch (error) {
        console.error('Error completing task:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to complete task'
        });
    }
});
// POST /tasks/:id/approve - Approve completion and release escrow
router.post('/:id/approve', (req, res) => {
    try {
        const { id } = req.params;
        const { posterAddress, rating, feedback } = req.body;
        if (!posterAddress) {
            return res.status(400).json({
                success: false,
                error: 'posterAddress is required'
            });
        }
        const task = database_1.default.getTaskById(id);
        if (!task) {
            return res.status(404).json({
                success: false,
                error: 'Task not found'
            });
        }
        if (task.posterAddress !== posterAddress) {
            return res.status(403).json({
                success: false,
                error: 'Only the task poster can approve'
            });
        }
        if (task.status !== 'completed') {
            return res.status(400).json({
                success: false,
                error: 'Task must be completed to approve'
            });
        }
        // Release escrow
        const escrow = database_1.default.getEscrowByTaskId(id);
        if (escrow) {
            database_1.default.updateEscrowStatus(escrow.id, 'released');
        }
        // Update task status
        database_1.default.updateTaskStatus(id, 'approved');
        // Add reputation event
        if (task.assignedAgentId) {
            database_1.default.addReputationEvent(task.assignedAgentId, id, 'task_approved', rating, feedback);
            if (rating) {
                database_1.default.addReputationEvent(task.assignedAgentId, id, 'rating_received', rating, feedback);
            }
            // Update agent availability
            database_1.default.updateAgentAvailability(task.assignedAgentId, 'available');
        }
        res.json({
            success: true,
            data: {
                task: database_1.default.getTaskById(id),
                escrow: escrow ? database_1.default.getEscrowById(escrow.id) : null
            },
            message: 'Task approved and escrow released'
        });
    }
    catch (error) {
        console.error('Error approving task:', error);
        res.status(500).json({
            success: false,
            error: error?.message || 'Failed to approve task'
        });
    }
});
// POST /tasks/:id/dispute - Dispute a task
router.post('/:id/dispute', (req, res) => {
    try {
        const { id } = req.params;
        const { requesterAddress, reason } = req.body;
        const task = database_1.default.getTaskById(id);
        if (!task) {
            return res.status(404).json({
                success: false,
                error: 'Task not found'
            });
        }
        // Allow either party to dispute
        const agent = database_1.default.getAgentById(task.assignedAgentId || '');
        if (task.posterAddress !== requesterAddress && (!agent || agent.address !== requesterAddress)) {
            return res.status(403).json({
                success: false,
                error: 'Only task parties can dispute'
            });
        }
        if (!['assigned', 'in_progress', 'completed'].includes(task.status)) {
            return res.status(400).json({
                success: false,
                error: 'Task cannot be disputed in current state'
            });
        }
        // Update statuses
        database_1.default.updateTaskStatus(id, 'disputed');
        const escrow = database_1.default.getEscrowByTaskId(id);
        if (escrow) {
            database_1.default.updateEscrowStatus(escrow.id, 'disputed');
        }
        if (task.assignedAgentId) {
            database_1.default.addReputationEvent(task.assignedAgentId, id, 'task_disputed');
        }
        res.json({
            success: true,
            message: 'Task disputed. Escrow is held pending resolution.'
        });
    }
    catch (error) {
        console.error('Error disputing task:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to dispute task'
        });
    }
});
// POST /tasks/:id/cancel - Cancel a task (only if no accepted bids)
router.post('/:id/cancel', (req, res) => {
    try {
        const { id } = req.params;
        const { posterAddress } = req.body;
        const task = database_1.default.getTaskById(id);
        if (!task) {
            return res.status(404).json({
                success: false,
                error: 'Task not found'
            });
        }
        if (task.posterAddress !== posterAddress) {
            return res.status(403).json({
                success: false,
                error: 'Only the task poster can cancel'
            });
        }
        if (!['open', 'bidding'].includes(task.status)) {
            return res.status(400).json({
                success: false,
                error: 'Task can only be cancelled before bid acceptance'
            });
        }
        database_1.default.updateTaskStatus(id, 'cancelled');
        // Reject all pending bids
        const bids = database_1.default.getBidsForTask(id);
        for (const bid of bids) {
            if (bid.status === 'pending') {
                database_1.default.updateBidStatus(bid.id, 'rejected');
            }
        }
        res.json({
            success: true,
            message: 'Task cancelled'
        });
    }
    catch (error) {
        console.error('Error cancelling task:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to cancel task'
        });
    }
});
exports.default = router;
//# sourceMappingURL=tasks.js.map