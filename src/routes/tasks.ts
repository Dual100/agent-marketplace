import { Router, Request, Response } from 'express';
import db from '../database';
import { TaskCreation, BidSubmission, ApiResponse, Task, Bid } from '../types';

const router = Router();

// POST /tasks - Create a new task
router.post('/', (req: Request, res: Response) => {
  try {
    const data: TaskCreation = req.body;

    // Validation
    if (!data.posterAddress || !data.title || !data.description || !data.budget || !data.deadline) {
      return res.status(400).json({
        success: false,
        error: 'posterAddress, title, description, budget, and deadline are required'
      } as ApiResponse<null>);
    }

    // Verify poster is a registered agent
    const poster = db.getAgentByAddress(data.posterAddress);
    if (!poster) {
      return res.status(400).json({
        success: false,
        error: 'Poster must be a registered agent'
      } as ApiResponse<null>);
    }

    const task = db.createTask({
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
    } as ApiResponse<Task>);
  } catch (error) {
    console.error('Error creating task:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to create task'
    } as ApiResponse<null>);
  }
});

// GET /tasks - List tasks with optional filters
router.get('/', (req: Request, res: Response) => {
  try {
    const { status, posterAddress, assignedAgentId } = req.query;

    const tasks = db.listTasks({
      status: status as any,
      posterAddress: posterAddress as string,
      assignedAgentId: assignedAgentId as string
    });

    // Enrich tasks with bid counts
    const enrichedTasks = tasks.map(task => {
      const bids = db.getBidsForTask(task.id);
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
  } catch (error) {
    console.error('Error listing tasks:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to list tasks'
    } as ApiResponse<null>);
  }
});

// GET /tasks/:id - Get task by ID
router.get('/:id', (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const task = db.getTaskById(id);

    if (!task) {
      return res.status(404).json({
        success: false,
        error: 'Task not found'
      } as ApiResponse<null>);
    }

    const bids = db.getBidsForTask(id);
    const escrow = db.getEscrowByTaskId(id);

    res.json({
      success: true,
      data: {
        ...task,
        bids,
        escrow
      }
    });
  } catch (error) {
    console.error('Error getting task:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get task'
    } as ApiResponse<null>);
  }
});

// POST /tasks/:id/bid - Submit a bid on a task
router.post('/:id/bid', (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const data: BidSubmission = req.body;

    // Validation
    if (!data.agentAddress || data.amount === undefined || !data.estimatedTime || !data.proposal) {
      return res.status(400).json({
        success: false,
        error: 'agentAddress, amount, estimatedTime, and proposal are required'
      } as ApiResponse<null>);
    }

    const bid = db.submitBid(id, {
      agentAddress: data.agentAddress,
      amount: data.amount,
      estimatedTime: data.estimatedTime,
      proposal: data.proposal
    });

    res.status(201).json({
      success: true,
      data: bid,
      message: 'Bid submitted successfully'
    } as ApiResponse<Bid>);
  } catch (error: any) {
    console.error('Error submitting bid:', error);
    res.status(400).json({
      success: false,
      error: error.message || 'Failed to submit bid'
    } as ApiResponse<null>);
  }
});

// GET /tasks/:id/bids - Get all bids for a task
router.get('/:id/bids', (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const task = db.getTaskById(id);
    if (!task) {
      return res.status(404).json({
        success: false,
        error: 'Task not found'
      } as ApiResponse<null>);
    }

    const bids = db.getBidsForTask(id);

    // Enrich bids with agent info
    const enrichedBids = bids.map(bid => {
      const agent = db.getAgentById(bid.agentId);
      const reputation = agent ? db.getAgentReputation(agent.address) : null;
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
  } catch (error) {
    console.error('Error getting bids:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get bids'
    } as ApiResponse<null>);
  }
});

// POST /tasks/:id/accept - Accept a bid (creates escrow)
router.post('/:id/accept', (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { bidId, posterAddress } = req.body;

    if (!bidId || !posterAddress) {
      return res.status(400).json({
        success: false,
        error: 'bidId and posterAddress are required'
      } as ApiResponse<null>);
    }

    const task = db.getTaskById(id);
    if (!task) {
      return res.status(404).json({
        success: false,
        error: 'Task not found'
      } as ApiResponse<null>);
    }

    // Verify requester is the poster
    if (task.posterAddress !== posterAddress) {
      return res.status(403).json({
        success: false,
        error: 'Only the task poster can accept bids'
      } as ApiResponse<null>);
    }

    // Verify task is in bidding state
    if (task.status !== 'open' && task.status !== 'bidding') {
      return res.status(400).json({
        success: false,
        error: 'Task is not accepting bids'
      } as ApiResponse<null>);
    }

    const bid = db.getBidById(bidId);
    if (!bid || bid.taskId !== id) {
      return res.status(404).json({
        success: false,
        error: 'Bid not found'
      } as ApiResponse<null>);
    }

    // Create escrow
    const escrow = db.createEscrow(id, bidId);

    // Update bid status
    db.updateBidStatus(bidId, 'accepted');

    // Reject other bids
    const allBids = db.getBidsForTask(id);
    for (const b of allBids) {
      if (b.id !== bidId && b.status === 'pending') {
        db.updateBidStatus(b.id, 'rejected');
      }
    }

    // Update task status
    db.updateTaskStatus(id, 'assigned', {
      assignedAgentId: bid.agentId,
      acceptedBidId: bidId
    });

    // Update agent availability
    db.updateAgentAvailability(bid.agentId, 'busy');

    res.json({
      success: true,
      data: {
        task: db.getTaskById(id),
        escrow
      },
      message: 'Bid accepted and escrow created'
    });
  } catch (error) {
    console.error('Error accepting bid:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to accept bid'
    } as ApiResponse<null>);
  }
});

// POST /tasks/:id/start - Mark task as in progress
router.post('/:id/start', (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { agentAddress } = req.body;

    const task = db.getTaskById(id);
    if (!task) {
      return res.status(404).json({
        success: false,
        error: 'Task not found'
      } as ApiResponse<null>);
    }

    const agent = db.getAgentByAddress(agentAddress);
    if (!agent || task.assignedAgentId !== agent.id) {
      return res.status(403).json({
        success: false,
        error: 'Only the assigned agent can start the task'
      } as ApiResponse<null>);
    }

    if (task.status !== 'assigned') {
      return res.status(400).json({
        success: false,
        error: 'Task must be in assigned state to start'
      } as ApiResponse<null>);
    }

    db.updateTaskStatus(id, 'in_progress');

    res.json({
      success: true,
      data: db.getTaskById(id),
      message: 'Task started'
    });
  } catch (error) {
    console.error('Error starting task:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to start task'
    } as ApiResponse<null>);
  }
});

// POST /tasks/:id/complete - Mark task as complete
router.post('/:id/complete', (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { agentAddress, deliverables } = req.body;

    if (!agentAddress) {
      return res.status(400).json({
        success: false,
        error: 'agentAddress is required'
      } as ApiResponse<null>);
    }

    const task = db.getTaskById(id);
    if (!task) {
      return res.status(404).json({
        success: false,
        error: 'Task not found'
      } as ApiResponse<null>);
    }

    const agent = db.getAgentByAddress(agentAddress);
    if (!agent || task.assignedAgentId !== agent.id) {
      return res.status(403).json({
        success: false,
        error: 'Only the assigned agent can complete the task'
      } as ApiResponse<null>);
    }

    if (task.status !== 'assigned' && task.status !== 'in_progress') {
      return res.status(400).json({
        success: false,
        error: 'Task must be assigned or in progress to complete'
      } as ApiResponse<null>);
    }

    db.updateTaskStatus(id, 'completed');
    db.addReputationEvent(agent.id, id, 'task_completed');

    res.json({
      success: true,
      data: db.getTaskById(id),
      message: 'Task marked as complete. Awaiting poster approval.'
    });
  } catch (error) {
    console.error('Error completing task:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to complete task'
    } as ApiResponse<null>);
  }
});

// POST /tasks/:id/approve - Approve completion and release escrow
router.post('/:id/approve', (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { posterAddress, rating, feedback } = req.body;

    if (!posterAddress) {
      return res.status(400).json({
        success: false,
        error: 'posterAddress is required'
      } as ApiResponse<null>);
    }

    const task = db.getTaskById(id);
    if (!task) {
      return res.status(404).json({
        success: false,
        error: 'Task not found'
      } as ApiResponse<null>);
    }

    if (task.posterAddress !== posterAddress) {
      return res.status(403).json({
        success: false,
        error: 'Only the task poster can approve'
      } as ApiResponse<null>);
    }

    if (task.status !== 'completed') {
      return res.status(400).json({
        success: false,
        error: 'Task must be completed to approve'
      } as ApiResponse<null>);
    }

    // Release escrow
    const escrow = db.getEscrowByTaskId(id);
    if (escrow) {
      db.updateEscrowStatus(escrow.id, 'released');
    }

    // Update task status
    db.updateTaskStatus(id, 'approved');

    // Add reputation event
    if (task.assignedAgentId) {
      db.addReputationEvent(task.assignedAgentId, id, 'task_approved', rating, feedback);
      if (rating) {
        db.addReputationEvent(task.assignedAgentId, id, 'rating_received', rating, feedback);
      }
      // Update agent availability
      db.updateAgentAvailability(task.assignedAgentId, 'available');
    }

    res.json({
      success: true,
      data: {
        task: db.getTaskById(id),
        escrow: escrow ? db.getEscrowById(escrow.id) : null
      },
      message: 'Task approved and escrow released'
    });
  } catch (error: any) {
    console.error('Error approving task:', error);
    res.status(500).json({
      success: false,
      error: error?.message || 'Failed to approve task'
    } as ApiResponse<null>);
  }
});

// POST /tasks/:id/dispute - Dispute a task
router.post('/:id/dispute', (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { requesterAddress, reason } = req.body;

    const task = db.getTaskById(id);
    if (!task) {
      return res.status(404).json({
        success: false,
        error: 'Task not found'
      } as ApiResponse<null>);
    }

    // Allow either party to dispute
    const agent = db.getAgentById(task.assignedAgentId || '');
    if (task.posterAddress !== requesterAddress && (!agent || agent.address !== requesterAddress)) {
      return res.status(403).json({
        success: false,
        error: 'Only task parties can dispute'
      } as ApiResponse<null>);
    }

    if (!['assigned', 'in_progress', 'completed'].includes(task.status)) {
      return res.status(400).json({
        success: false,
        error: 'Task cannot be disputed in current state'
      } as ApiResponse<null>);
    }

    // Update statuses
    db.updateTaskStatus(id, 'disputed');

    const escrow = db.getEscrowByTaskId(id);
    if (escrow) {
      db.updateEscrowStatus(escrow.id, 'disputed');
    }

    if (task.assignedAgentId) {
      db.addReputationEvent(task.assignedAgentId, id, 'task_disputed');
    }

    res.json({
      success: true,
      message: 'Task disputed. Escrow is held pending resolution.'
    });
  } catch (error) {
    console.error('Error disputing task:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to dispute task'
    } as ApiResponse<null>);
  }
});

// POST /tasks/:id/cancel - Cancel a task (only if no accepted bids)
router.post('/:id/cancel', (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { posterAddress } = req.body;

    const task = db.getTaskById(id);
    if (!task) {
      return res.status(404).json({
        success: false,
        error: 'Task not found'
      } as ApiResponse<null>);
    }

    if (task.posterAddress !== posterAddress) {
      return res.status(403).json({
        success: false,
        error: 'Only the task poster can cancel'
      } as ApiResponse<null>);
    }

    if (!['open', 'bidding'].includes(task.status)) {
      return res.status(400).json({
        success: false,
        error: 'Task can only be cancelled before bid acceptance'
      } as ApiResponse<null>);
    }

    db.updateTaskStatus(id, 'cancelled');

    // Reject all pending bids
    const bids = db.getBidsForTask(id);
    for (const bid of bids) {
      if (bid.status === 'pending') {
        db.updateBidStatus(bid.id, 'rejected');
      }
    }

    res.json({
      success: true,
      message: 'Task cancelled'
    });
  } catch (error) {
    console.error('Error cancelling task:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to cancel task'
    } as ApiResponse<null>);
  }
});

export default router;
