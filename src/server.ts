import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import path from 'path';
import agentsRouter from './routes/agents';
import tasksRouter from './routes/tasks';
import escrowRouter from './routes/escrow';
import db from './database';

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

// Request logging
app.use((req: Request, res: Response, next: NextFunction) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    console.log(`${req.method} ${req.path} ${res.statusCode} ${duration}ms`);
  });
  next();
});

// Ensure database is ready middleware
app.use(async (req: Request, res: Response, next: NextFunction) => {
  try {
    await db.ensureReady();
    next();
  } catch (error) {
    console.error('Database not ready:', error);
    res.status(503).json({
      success: false,
      error: 'Database is initializing, please try again'
    });
  }
});

// API Routes
app.use('/api/agents', agentsRouter);
app.use('/api/tasks', tasksRouter);
app.use('/api/escrow', escrowRouter);

// Dashboard stats endpoint
app.get('/api/dashboard', (req: Request, res: Response) => {
  try {
    const stats = db.getDashboardStats();
    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    console.error('Error getting dashboard stats:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get dashboard stats'
    });
  }
});

// Leaderboard endpoint
app.get('/api/leaderboard', (req: Request, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string) || 10;
    const leaderboard = db.getLeaderboard(limit);
    res.json({
      success: true,
      data: leaderboard
    });
  } catch (error) {
    console.error('Error getting leaderboard:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get leaderboard'
    });
  }
});

// Activity feed endpoint
app.get('/api/activity', (req: Request, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string) || 20;
    const activity = db.getRecentActivity(limit);
    res.json({
      success: true,
      data: activity
    });
  } catch (error) {
    console.error('Error getting activity:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get activity'
    });
  }
});

// Health check
app.get('/api/health', (req: Request, res: Response) => {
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
app.get('*', (req: Request, res: Response) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

// Error handling middleware
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  console.error('Unhandled error:', err);
  res.status(500).json({
    success: false,
    error: 'Internal server error'
  });
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received. Shutting down gracefully...');
  db.close();
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('SIGINT received. Shutting down gracefully...');
  db.close();
  process.exit(0);
});

// Start server after database is ready
async function startServer() {
  await db.ensureReady();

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

export default app;
