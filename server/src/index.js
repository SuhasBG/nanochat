const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const { initDb } = require('./db/database');
const { setupSocket } = require('./socket/socketHandler');

const authRoutes = require('./routes/auth');
const usersRoutes = require('./routes/users');
const conversationsRoutes = require('./routes/conversations');
const messagesRoutes = require('./routes/messages');

const PORT = process.env.PORT || 3001;
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';

function createApp() {
  const app = express();

  app.use(cors({ origin: CLIENT_URL, credentials: true }));
  app.use(express.json());

  app.use('/api/auth', authRoutes);
  app.use('/api/users', usersRoutes);
  app.use('/api/conversations', conversationsRoutes);
  app.use('/api/messages', messagesRoutes);

  app.get('/health', (req, res) =>
    res.json({ status: 'ok', time: new Date().toISOString() })
  );

  return app;
}

function createServer(app) {
  const httpServer = http.createServer(app);
  const io = new Server(httpServer, {
    cors: { origin: CLIENT_URL, credentials: true },
  });
  setupSocket(io);
  return httpServer;
}

// Main entry
if (require.main === module) {
  (async () => {
    await initDb();
    const app = createApp();
    const server = createServer(app);
    server.listen(PORT, () => {
      console.log(`🚀 NanoChat server on http://localhost:${PORT}`);
      console.log(`   Health: http://localhost:${PORT}/health`);
    });
  })();
}

module.exports = { createApp, createServer };
