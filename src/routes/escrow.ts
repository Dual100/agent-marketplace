import { Router, Request, Response } from 'express';
import db from '../database';
import { ApiResponse, Escrow } from '../types';

const router = Router();

// GET /escrow - List all escrows with optional filters
router.get('/', (req: Request, res: Response) => {
  try {
    const { status, posterAddress, agentAddress } = req.query;

    // Get all tasks and their escrows
    const tasks = db.listTasks();
    const escrows: Escrow[] = [];

    for (const task of tasks) {
      const escrow = db.getEscrowByTaskId(task.id);
      if (escrow) {
        // Apply filters
        if (status && escrow.status !== status) continue;
        if (posterAddress && escrow.posterAddress !== posterAddress) continue;
        if (agentAddress && escrow.agentAddress !== agentAddress) continue;
        escrows.push(escrow);
      }
    }

    res.json({
      success: true,
      data: escrows
    });
  } catch (error) {
    console.error('Error listing escrows:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to list escrows'
    } as ApiResponse<null>);
  }
});

// GET /escrow/:id - Get escrow by ID
router.get('/:id', (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const escrow = db.getEscrowById(id);

    if (!escrow) {
      return res.status(404).json({
        success: false,
        error: 'Escrow not found'
      } as ApiResponse<null>);
    }

    // Get related task and bid info
    const task = db.getTaskById(escrow.taskId);
    const bid = db.getBidById(escrow.bidId);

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
  } catch (error) {
    console.error('Error getting escrow:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get escrow'
    } as ApiResponse<null>);
  }
});

// GET /escrow/task/:taskId - Get escrow by task ID
router.get('/task/:taskId', (req: Request, res: Response) => {
  try {
    const { taskId } = req.params;

    const escrow = db.getEscrowByTaskId(taskId);

    if (!escrow) {
      return res.status(404).json({
        success: false,
        error: 'Escrow not found for this task'
      } as ApiResponse<null>);
    }

    res.json({
      success: true,
      data: escrow
    });
  } catch (error) {
    console.error('Error getting escrow:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get escrow'
    } as ApiResponse<null>);
  }
});

// GET /escrow/stats - Get escrow statistics
router.get('/stats/summary', (req: Request, res: Response) => {
  try {
    const tasks = db.listTasks();
    let totalFunded = 0;
    let totalReleased = 0;
    let totalDisputed = 0;
    let fundedCount = 0;
    let releasedCount = 0;
    let disputedCount = 0;

    for (const task of tasks) {
      const escrow = db.getEscrowByTaskId(task.id);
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
  } catch (error) {
    console.error('Error getting escrow stats:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get escrow stats'
    } as ApiResponse<null>);
  }
});

// POST /escrow/:id/refund - Refund escrow (admin/dispute resolution)
router.post('/:id/refund', (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { adminKey, reason } = req.body;

    // Admin key check (required for escrow operations)
    if (!process.env.ADMIN_KEY || adminKey !== process.env.ADMIN_KEY) {
      return res.status(403).json({
        success: false,
        error: 'Unauthorized'
      } as ApiResponse<null>);
    }

    const escrow = db.getEscrowById(id);
    if (!escrow) {
      return res.status(404).json({
        success: false,
        error: 'Escrow not found'
      } as ApiResponse<null>);
    }

    if (escrow.status !== 'funded' && escrow.status !== 'disputed') {
      return res.status(400).json({
        success: false,
        error: 'Escrow cannot be refunded in current state'
      } as ApiResponse<null>);
    }

    db.updateEscrowStatus(id, 'refunded');

    // Update related task
    const task = db.getTaskById(escrow.taskId);
    if (task) {
      db.updateTaskStatus(task.id, 'cancelled');
      if (task.assignedAgentId) {
        db.updateAgentAvailability(task.assignedAgentId, 'available');
      }
    }

    res.json({
      success: true,
      data: db.getEscrowById(id),
      message: 'Escrow refunded'
    });
  } catch (error) {
    console.error('Error refunding escrow:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to refund escrow'
    } as ApiResponse<null>);
  }
});

export default router;
