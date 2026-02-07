"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const database_1 = __importDefault(require("../database"));
const router = (0, express_1.Router)();
// GET /escrow - List all escrows with optional filters
router.get('/', (req, res) => {
    try {
        const { status, posterAddress, agentAddress } = req.query;
        // Get all tasks and their escrows
        const tasks = database_1.default.listTasks();
        const escrows = [];
        for (const task of tasks) {
            const escrow = database_1.default.getEscrowByTaskId(task.id);
            if (escrow) {
                // Apply filters
                if (status && escrow.status !== status)
                    continue;
                if (posterAddress && escrow.posterAddress !== posterAddress)
                    continue;
                if (agentAddress && escrow.agentAddress !== agentAddress)
                    continue;
                escrows.push(escrow);
            }
        }
        res.json({
            success: true,
            data: escrows
        });
    }
    catch (error) {
        console.error('Error listing escrows:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to list escrows'
        });
    }
});
// GET /escrow/:id - Get escrow by ID
router.get('/:id', (req, res) => {
    try {
        const { id } = req.params;
        const escrow = database_1.default.getEscrowById(id);
        if (!escrow) {
            return res.status(404).json({
                success: false,
                error: 'Escrow not found'
            });
        }
        // Get related task and bid info
        const task = database_1.default.getTaskById(escrow.taskId);
        const bid = database_1.default.getBidById(escrow.bidId);
        res.json({
            success: true,
            data: {
                ...escrow,
                task: task ? {
                    id: task.id,
                    title: task.title,
                    status: task.status
                } : null,
                bid: bid ? {
                    id: bid.id,
                    proposal: bid.proposal,
                    estimatedTime: bid.estimatedTime
                } : null
            }
        });
    }
    catch (error) {
        console.error('Error getting escrow:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get escrow'
        });
    }
});
// GET /escrow/task/:taskId - Get escrow by task ID
router.get('/task/:taskId', (req, res) => {
    try {
        const { taskId } = req.params;
        const escrow = database_1.default.getEscrowByTaskId(taskId);
        if (!escrow) {
            return res.status(404).json({
                success: false,
                error: 'Escrow not found for this task'
            });
        }
        res.json({
            success: true,
            data: escrow
        });
    }
    catch (error) {
        console.error('Error getting escrow:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get escrow'
        });
    }
});
// GET /escrow/stats - Get escrow statistics
router.get('/stats/summary', (req, res) => {
    try {
        const tasks = database_1.default.listTasks();
        let totalFunded = 0;
        let totalReleased = 0;
        let totalDisputed = 0;
        let fundedCount = 0;
        let releasedCount = 0;
        let disputedCount = 0;
        for (const task of tasks) {
            const escrow = database_1.default.getEscrowByTaskId(task.id);
            if (escrow) {
                switch (escrow.status) {
                    case 'funded':
                        totalFunded += escrow.amount;
                        fundedCount++;
                        break;
                    case 'released':
                        totalReleased += escrow.amount;
                        releasedCount++;
                        break;
                    case 'disputed':
                        totalDisputed += escrow.amount;
                        disputedCount++;
                        break;
                }
            }
        }
        res.json({
            success: true,
            data: {
                funded: {
                    count: fundedCount,
                    totalAmount: totalFunded,
                    formattedAmount: `$${(totalFunded / 100).toFixed(2)}`
                },
                released: {
                    count: releasedCount,
                    totalAmount: totalReleased,
                    formattedAmount: `$${(totalReleased / 100).toFixed(2)}`
                },
                disputed: {
                    count: disputedCount,
                    totalAmount: totalDisputed,
                    formattedAmount: `$${(totalDisputed / 100).toFixed(2)}`
                }
            }
        });
    }
    catch (error) {
        console.error('Error getting escrow stats:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get escrow stats'
        });
    }
});
// POST /escrow/:id/refund - Refund escrow (admin/dispute resolution)
router.post('/:id/refund', (req, res) => {
    try {
        const { id } = req.params;
        const { adminKey, reason } = req.body;
        // Simple admin key check (in production, use proper auth)
        if (adminKey !== process.env.ADMIN_KEY && adminKey !== 'admin-secret') {
            return res.status(403).json({
                success: false,
                error: 'Unauthorized'
            });
        }
        const escrow = database_1.default.getEscrowById(id);
        if (!escrow) {
            return res.status(404).json({
                success: false,
                error: 'Escrow not found'
            });
        }
        if (escrow.status !== 'funded' && escrow.status !== 'disputed') {
            return res.status(400).json({
                success: false,
                error: 'Escrow cannot be refunded in current state'
            });
        }
        database_1.default.updateEscrowStatus(id, 'refunded');
        // Update related task
        const task = database_1.default.getTaskById(escrow.taskId);
        if (task) {
            database_1.default.updateTaskStatus(task.id, 'cancelled');
            if (task.assignedAgentId) {
                database_1.default.updateAgentAvailability(task.assignedAgentId, 'available');
            }
        }
        res.json({
            success: true,
            data: database_1.default.getEscrowById(id),
            message: 'Escrow refunded'
        });
    }
    catch (error) {
        console.error('Error refunding escrow:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to refund escrow'
        });
    }
});
exports.default = router;
//# sourceMappingURL=escrow.js.map