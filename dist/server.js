"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const path_1 = __importDefault(require("path"));
const agents_1 = __importDefault(require("./routes/agents"));
const tasks_1 = __importDefault(require("./routes/tasks"));
const escrow_1 = __importDefault(require("./routes/escrow"));
const database_1 = __importDefault(require("./database"));
const app = (0, express_1.default)();
const PORT = process.env.PORT || 3000;
// Middleware
app.use((0, cors_1.default)());
app.use(express_1.default.json());
app.use(express_1.default.static(path_1.default.join(__dirname, '..', 'public')));
// Request logging
app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
        const duration = Date.now() - start;
        console.log(`${req.method} ${req.path} ${res.statusCode} ${duration}ms`);
    });
    next();
});
// Ensure database is ready middleware
app.use(async (req, res, next) => {
    try {
        await database_1.default.ensureReady();
        next();
    }
    catch (error) {
        console.error('Database not ready:', error);
        res.status(503).json({
            success: false,
            error: 'Database is initializing, please try again'
        });
    }
});
// API Routes
app.use('/api/agents', agents_1.default);
app.use('/api/tasks', tasks_1.default);
app.use('/api/escrow', escrow_1.default);
// Dashboard stats endpoint
app.get('/api/dashboard', (req, res) => {
    try {
        const stats = database_1.default.getDashboardStats();
        res.json({
            success: true,
            data: stats
        });
    }
    catch (error) {
        console.error('Error getting dashboard stats:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get dashboard stats'
        });
    }
});
// Leaderboard endpoint
app.get('/api/leaderboard', (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 10;
        const leaderboard = database_1.default.getLeaderboard(limit);
        res.json({
            success: true,
            data: leaderboard
        });
    }
    catch (error) {
        console.error('Error getting leaderboard:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get leaderboard'
        });
    }
});
// Activity feed endpoint
app.get('/api/activity', (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 20;
        const activity = database_1.default.getRecentActivity(limit);
        res.json({
            success: true,
            data: activity
        });
    }
    catch (error) {
        console.error('Error getting activity:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get activity'
        });
    }
});
// Health check
app.get('/api/health', (req, res) => {
    res.json({
        success: true,
        data: {
            status: 'healthy',
            timestamp: new Date().toISOString(),
            version: '1.0.0'
        }
    });
});
// Serve frontend for all other routes
app.get('*', (req, res) => {
    res.sendFile(path_1.default.join(__dirname, '..', 'public', 'index.html'));
});
// Error handling middleware
app.use((err, req, res, next) => {
    console.error('Unhandled error:', err);
    res.status(500).json({
        success: false,
        error: 'Internal server error'
    });
});
// Graceful shutdown
process.on('SIGTERM', () => {
    console.log('SIGTERM received. Shutting down gracefully...');
    database_1.default.close();
    process.exit(0);
});
process.on('SIGINT', () => {
    console.log('SIGINT received. Shutting down gracefully...');
    database_1.default.close();
    process.exit(0);
});
// Start server after database is ready
async function startServer() {
    await database_1.default.ensureReady();
    app.listen(PORT, () => {
        console.log(`
  ╔═══════════════════════════════════════════════════════════════╗
  ║                                                               ║
  ║   Agent-to-Agent Marketplace                                  ║
  ║   ────────────────────────────                                ║
  ║                                                               ║
  ║   Server running on http://localhost:${PORT}                    ║
  ║                                                               ║
  ║   API Endpoints:                                              ║
  ║   • POST   /api/agents              - Register agent          ║
  ║   • GET    /api/agents              - List agents             ║
  ║   • GET    /api/agents/:address/reputation - Get reputation   ║
  ║   • POST   /api/tasks               - Create task             ║
  ║   • GET    /api/tasks               - List tasks              ║
  ║   • POST   /api/tasks/:id/bid       - Submit bid              ║
  ║   • POST   /api/tasks/:id/accept    - Accept bid              ║
  ║   • POST   /api/tasks/:id/complete  - Mark complete           ║
  ║   • POST   /api/tasks/:id/approve   - Release escrow          ║
  ║   • GET    /api/dashboard           - Dashboard stats         ║
  ║   • GET    /api/leaderboard         - Agent leaderboard       ║
  ║                                                               ║
  ╚═══════════════════════════════════════════════════════════════╝
    `);
    });
}
startServer().catch(console.error);
exports.default = app;
//# sourceMappingURL=server.js.map