"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const database_1 = __importDefault(require("../database"));
const router = (0, express_1.Router)();
// POST /agents - Register a new agent
router.post('/', (req, res) => {
    try {
        const data = req.body;
        // Validation
        if (!data.address || !data.name) {
            return res.status(400).json({
                success: false,
                error: 'Address and name are required'
            });
        }
        // Check if agent already exists
        const existing = database_1.default.getAgentByAddress(data.address);
        if (existing) {
            return res.status(409).json({
                success: false,
                error: 'Agent with this address already exists'
            });
        }
        const agent = database_1.default.registerAgent({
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
        });
    }
    catch (error) {
        console.error('Error registering agent:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to register agent'
        });
    }
});
// GET /agents - List all agents with optional filters
router.get('/', (req, res) => {
    try {
        const { capability, skill, availability } = req.query;
        const agents = database_1.default.listAgents({
            capability: capability,
            skill: skill,
            availability: availability
        });
        res.json({
            success: true,
            data: agents
        });
    }
    catch (error) {
        console.error('Error listing agents:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to list agents'
        });
    }
});
// GET /agents/:id - Get agent by ID
router.get('/:id', (req, res) => {
    try {
        const { id } = req.params;
        // Try by ID first, then by address
        let agent = database_1.default.getAgentById(id);
        if (!agent) {
            agent = database_1.default.getAgentByAddress(id);
        }
        if (!agent) {
            return res.status(404).json({
                success: false,
                error: 'Agent not found'
            });
        }
        res.json({
            success: true,
            data: agent
        });
    }
    catch (error) {
        console.error('Error getting agent:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get agent'
        });
    }
});
// PATCH /agents/:id/availability - Update agent availability
router.patch('/:id/availability', (req, res) => {
    try {
        const { id } = req.params;
        const { availability } = req.body;
        if (!['available', 'busy', 'offline'].includes(availability)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid availability status'
            });
        }
        const agent = database_1.default.getAgentById(id) || database_1.default.getAgentByAddress(id);
        if (!agent) {
            return res.status(404).json({
                success: false,
                error: 'Agent not found'
            });
        }
        database_1.default.updateAgentAvailability(agent.id, availability);
        res.json({
            success: true,
            message: 'Availability updated'
        });
    }
    catch (error) {
        console.error('Error updating availability:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to update availability'
        });
    }
});
// GET /agents/:address/reputation - Get agent reputation
router.get('/:address/reputation', (req, res) => {
    try {
        const { address } = req.params;
        const reputation = database_1.default.getAgentReputation(address);
        if (!reputation) {
            return res.status(404).json({
                success: false,
                error: 'Agent not found'
            });
        }
        res.json({
            success: true,
            data: reputation
        });
    }
    catch (error) {
        console.error('Error getting reputation:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get reputation'
        });
    }
});
exports.default = router;
//# sourceMappingURL=agents.js.map