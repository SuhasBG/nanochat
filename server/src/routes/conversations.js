const express = require('express');
const { getDb } = require('../db/database');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

function getConversationDetails(db, convId, userId) {
  const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(convId);
  const members = db
    .prepare(
      `SELECT u.id, u.username, u.avatar_color, u.is_online, u.last_seen
       FROM conversation_members cm
       JOIN users u ON u.id = cm.user_id
       WHERE cm.conversation_id = ?`
    )
    .all(convId);
  const other_user = !conv.is_group ? members.find((m) => m.id !== userId) || null : null;
  return { ...conv, members, other_user };
}

// GET /api/conversations — list user's conversations with last message + unread count
router.get('/', authenticateToken, (req, res) => {
  const db = getDb();
  const uid = req.user.id;

  const conversations = db
    .prepare(
      `SELECT
        c.id, c.name, c.is_group, c.avatar_color, c.created_at,
        m.content      AS last_message,
        m.created_at   AS last_message_at,
        u2.username    AS last_message_sender,
        (
          SELECT COUNT(*) FROM messages msg
          LEFT JOIN message_reads mr ON mr.message_id = msg.id AND mr.user_id = ?
          WHERE msg.conversation_id = c.id AND mr.message_id IS NULL AND msg.sender_id != ?
        ) AS unread_count
       FROM conversations c
       JOIN conversation_members cm ON cm.conversation_id = c.id AND cm.user_id = ?
       LEFT JOIN messages m ON m.id = (
         SELECT id FROM messages WHERE conversation_id = c.id ORDER BY created_at DESC LIMIT 1
       )
       LEFT JOIN users u2 ON u2.id = m.sender_id
       ORDER BY COALESCE(m.created_at, c.created_at) DESC`
    )
    .all(uid, uid, uid);

  const enriched = conversations.map((conv) => {
    if (!conv.is_group) {
      const other = db
        .prepare(
          `SELECT u.id, u.username, u.avatar_color, u.is_online, u.last_seen
           FROM conversation_members cm
           JOIN users u ON u.id = cm.user_id
           WHERE cm.conversation_id = ? AND cm.user_id != ?`
        )
        .get(conv.id, uid);
      return { ...conv, other_user: other || null };
    }
    return conv;
  });

  res.json({ conversations: enriched });
});

// POST /api/conversations/dm — create or return existing DM
router.post('/dm', authenticateToken, (req, res) => {
  const { userId } = req.body;
  if (!userId) return res.status(400).json({ error: 'userId is required' });

  const db = getDb();

  const existing = db
    .prepare(
      `SELECT c.id FROM conversations c
       JOIN conversation_members cm1 ON cm1.conversation_id = c.id AND cm1.user_id = ?
       JOIN conversation_members cm2 ON cm2.conversation_id = c.id AND cm2.user_id = ?
       WHERE c.is_group = 0`
    )
    .get(req.user.id, Number(userId));

  if (existing) {
    return res.json({ conversation: getConversationDetails(db, existing.id, req.user.id) });
  }

  const result = db
    .prepare('INSERT INTO conversations (is_group, created_by) VALUES (0, ?)')
    .run(req.user.id);
  const convId = result.lastInsertRowid;

  db.prepare('INSERT INTO conversation_members (conversation_id, user_id) VALUES (?, ?)').run(convId, req.user.id);
  db.prepare('INSERT INTO conversation_members (conversation_id, user_id) VALUES (?, ?)').run(convId, Number(userId));

  res.status(201).json({ conversation: getConversationDetails(db, convId, req.user.id) });
});

// POST /api/conversations/group — create a group chat
router.post('/group', authenticateToken, (req, res) => {
  const { name, memberIds } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ error: 'Group name is required' });

  const db = getDb();
  const colors = ['#5b8dee', '#e74c3c', '#2ecc71', '#f39c12', '#9b59b6'];
  const avatarColor = colors[Math.floor(Math.random() * colors.length)];

  const result = db
    .prepare('INSERT INTO conversations (name, is_group, avatar_color, created_by) VALUES (?, 1, ?, ?)')
    .run(name.trim(), avatarColor, req.user.id);
  const convId = result.lastInsertRowid;

  db.prepare('INSERT INTO conversation_members (conversation_id, user_id) VALUES (?, ?)').run(convId, req.user.id);

  if (Array.isArray(memberIds)) {
    for (const mid of memberIds) {
      db.prepare(
        'INSERT OR IGNORE INTO conversation_members (conversation_id, user_id) VALUES (?, ?)'
      ).run(convId, Number(mid));
    }
  }

  res.status(201).json({ conversation: getConversationDetails(db, convId, req.user.id) });
});

// GET /api/conversations/:id
router.get('/:id', authenticateToken, (req, res) => {
  const db = getDb();
  const membership = db
    .prepare('SELECT 1 FROM conversation_members WHERE conversation_id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);

  if (!membership) return res.status(403).json({ error: 'Not a member of this conversation' });

  res.json({ conversation: getConversationDetails(db, req.params.id, req.user.id) });
});

module.exports = router;
