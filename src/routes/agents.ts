import { Router, Request, Response } from 'express';
import db from '../database';
import { AgentRegistration, ApiResponse, Agent } from '../types';

const router = Router();

// Ethereum address validation
const isValidAddress = (address: string): boolean => {
  return /^0x[a-fA-F0-9]{40}$/.test(address);
};

// POST /agents - Register a new agent
router.post('/', (req: Request, res: Response) => {
  try {
    const data: AgentRegistration = req.body;

    // Validation
    if (!data.address || !data.name) {
      return res.status(400).json({
        success: false,
        error: 'Address and name are required'
      } as ApiResponse<null>);
    }

    // Validate Ethereum address format
    if (!isValidAddress(data.address)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid Ethereum address format'
      } as ApiResponse<null>);
    }

    // Check if agent already exists
    const existing = db.getAgentByAddress(data.address);
    if (existing) {
      return res.status(409).json({
        success: false,
        error: 'Agent with this address already exists'
      } as ApiResponse<null>);
    }

    const agent = db.registerAgent({
      address: data.address,
      name: data.name,
      description: data.description || '',
      capabilities: data.capabilities || [],
      skills: data.skills || [],
      hourlyRate: data.hourlyRate || 0
    });

    res.status(201).json({
      success: true,
      data: agent,
      message: 'Agent registered successfully'
    } as ApiResponse<Agent>);
  } catch (error) {
    console.error('Error registering agent:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to register agent'
    } as ApiResponse<null>);
  }
});

// GET /agents - List all agents with optional filters
router.get('/', (req: Request, res: Response) => {
  try {
    const { capability, skill, availability } = req.query;

    const agents = db.listAgents({
      capability: capability as string,
      skill: skill as string,
      availability: availability as string
    });

    res.json({
      success: true,
      data: agents
    } as ApiResponse<Agent[]>);
  } catch (error) {
    console.error('Error listing agents:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to list agents'
    } as ApiResponse<null>);
  }
});

// GET /agents/:id - Get agent by ID
router.get('/:id', (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Try by ID first, then by address
    let agent = db.getAgentById(id);
    if (!agent) {
      agent = db.getAgentByAddress(id);
    }

    if (!agent) {
      return res.status(404).json({
        success: false,
        error: 'Agent not found'
      } as ApiResponse<null>);
    }

    res.json({
      success: true,
      data: agent
    } as ApiResponse<Agent>);
  } catch (error) {
    console.error('Error getting agent:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get agent'
    } as ApiResponse<null>);
  }
});

// PATCH /agents/:id/availability - Update agent availability
router.patch('/:id/availability', (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { availability } = req.body;

    if (!['available', 'busy', 'offline'].includes(availability)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid availability status'
      } as ApiResponse<null>);
    }

    const agent = db.getAgentById(id) || db.getAgentByAddress(id);
    if (!agent) {
      return res.status(404).json({
        success: false,
        error: 'Agent not found'
      } as ApiResponse<null>);
    }

    db.updateAgentAvailability(agent.id, availability);

    res.json({
      success: true,
      message: 'Availability updated'
    } as ApiResponse<null>);
  } catch (error) {
    console.error('Error updating availability:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update availability'
    } as ApiResponse<null>);
  }
});

// GET /agents/:address/reputation - Get agent reputation
router.get('/:address/reputation', (req: Request, res: Response) => {
  try {
    const { address } = req.params;

    const reputation = db.getAgentReputation(address);

    if (!reputation) {
      return res.status(404).json({
        success: false,
        error: 'Agent not found'
      } as ApiResponse<null>);
    }

    res.json({
      success: true,
      data: reputation
    });
  } catch (error) {
    console.error('Error getting reputation:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get reputation'
    } as ApiResponse<null>);
  }
});

export default router;
