const express = require('express');
const { getDb } = require('../db/database');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

// GET /api/messages/:conversationId — fetch messages (newest first, then reversed)
router.get('/:conversationId', authenticateToken, (req, res) => {
  const { conversationId } = req.params;
  const { before, limit = 50 } = req.query;
  const db = getDb();

  const membership = db
    .prepare('SELECT 1 FROM conversation_members WHERE conversation_id = ? AND user_id = ?')
    .get(conversationId, req.user.id);
  if (!membership) return res.status(403).json({ error: 'Not a member of this conversation' });

  let query = `
    SELECT m.*, u.username AS sender_username, u.avatar_color AS sender_avatar_color
    FROM messages m
    JOIN users u ON u.id = m.sender_id
    WHERE m.conversation_id = ?`;
  const params = [conversationId];

  if (before) {
    query += ' AND m.id < ?';
    params.push(Number(before));
  }

  query += ' ORDER BY m.created_at DESC LIMIT ?';
  params.push(parseInt(limit, 10));

  const messages = db.prepare(query).all(...params).reverse();
  res.json({ messages });
});

// POST /api/messages/:conversationId — REST fallback send
router.post('/:conversationId', authenticateToken, (req, res) => {
  const { content } = req.body;
  const { conversationId } = req.params;
  const db = getDb();

  if (!content || !content.trim()) {
    return res.status(400).json({ error: 'Message content is required' });
  }

  const membership = db
    .prepare('SELECT 1 FROM conversation_members WHERE conversation_id = ? AND user_id = ?')
    .get(conversationId, req.user.id);
  if (!membership) return res.status(403).json({ error: 'Not a member of this conversation' });

  const result = db
    .prepare('INSERT INTO messages (conversation_id, sender_id, content) VALUES (?, ?, ?)')
    .run(conversationId, req.user.id, content.trim());

  const message = db
    .prepare(
      `SELECT m.*, u.username AS sender_username, u.avatar_color AS sender_avatar_color
       FROM messages m JOIN users u ON u.id = m.sender_id WHERE m.id = ?`
    )
    .get(result.lastInsertRowid);

  res.status(201).json({ message });
});

module.exports = router;
