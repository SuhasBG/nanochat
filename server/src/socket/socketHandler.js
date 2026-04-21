const jwt = require('jsonwebtoken');
const { getDb } = require('../db/database');
const { JWT_SECRET } = require('../middleware/auth');

function setupSocket(io) {
  // Authenticate all socket connections via JWT
  io.use((socket, next) => {
    const token = socket.handshake.auth.token;
    if (!token) return next(new Error('Authentication required'));

    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      const db = getDb();
      const user = db
        .prepare('SELECT id, username, avatar_color FROM users WHERE id = ?')
        .get(decoded.userId);
      if (!user) return next(new Error('User not found'));
      socket.user = user;
      next();
    } catch (err) {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    const db = getDb();
    const { id: userId, username } = socket.user;

    // Mark online
    db.prepare('UPDATE users SET is_online = 1 WHERE id = ?').run(userId);
    socket.broadcast.emit('user_online', { userId });

    // Auto-join all user's conversation rooms
    const convIds = db
      .prepare('SELECT conversation_id FROM conversation_members WHERE user_id = ?')
      .all(userId);
    convIds.forEach(({ conversation_id }) => {
      socket.join(`conv:${conversation_id}`);
    });

    // --- Events ---

    socket.on('join_conversation', ({ conversationId }) => {
      const ok = db
        .prepare('SELECT 1 FROM conversation_members WHERE conversation_id = ? AND user_id = ?')
        .get(conversationId, userId);
      if (ok) socket.join(`conv:${conversationId}`);
    });

    socket.on('leave_conversation', ({ conversationId }) => {
      socket.leave(`conv:${conversationId}`);
    });

    socket.on('send_message', ({ conversationId, content }) => {
      if (!content || !String(content).trim()) return;

      const ok = db
        .prepare('SELECT 1 FROM conversation_members WHERE conversation_id = ? AND user_id = ?')
        .get(conversationId, userId);
      if (!ok) return;

      const result = db
        .prepare('INSERT INTO messages (conversation_id, sender_id, content) VALUES (?, ?, ?)')
        .run(conversationId, userId, String(content).trim());

      const message = db
        .prepare(
          `SELECT m.*, u.username AS sender_username, u.avatar_color AS sender_avatar_color
           FROM messages m JOIN users u ON u.id = m.sender_id WHERE m.id = ?`
        )
        .get(result.lastInsertRowid);

      io.to(`conv:${conversationId}`).emit('new_message', { message });
    });

    socket.on('typing_start', ({ conversationId }) => {
      socket.to(`conv:${conversationId}`).emit('user_typing', {
        userId,
        username,
        conversationId,
      });
    });

    socket.on('typing_stop', ({ conversationId }) => {
      socket.to(`conv:${conversationId}`).emit('user_stop_typing', {
        userId,
        conversationId,
      });
    });

    socket.on('mark_read', ({ messageId, conversationId }) => {
      try {
        db.prepare(
          'INSERT OR IGNORE INTO message_reads (message_id, user_id) VALUES (?, ?)'
        ).run(messageId, userId);
        socket.to(`conv:${conversationId}`).emit('message_read', {
          messageId,
          userId,
          conversationId,
        });
      } catch (_) {}
    });

    socket.on('disconnect', () => {
      const lastSeen = new Date().toISOString();
      db.prepare('UPDATE users SET is_online = 0, last_seen = ? WHERE id = ?').run(lastSeen, userId);
      socket.broadcast.emit('user_offline', { userId, lastSeen });
    });
  });
}

module.exports = { setupSocket };
