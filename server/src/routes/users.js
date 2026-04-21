const express = require('express');
const { getDb } = require('../db/database');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

// GET /api/users/search?q=
router.get('/search', authenticateToken, (req, res) => {
  const { q } = req.query;
  if (!q || q.trim().length < 1) return res.json({ users: [] });

  const db = getDb();
  const users = db
    .prepare(
      `SELECT id, username, email, avatar_color, bio, is_online, last_seen
       FROM users
       WHERE username LIKE ? AND id != ?
       LIMIT 20`
    )
    .all(`%${q.trim()}%`, req.user.id);

  res.json({ users });
});

// GET /api/users/:id
router.get('/:id', authenticateToken, (req, res) => {
  const db = getDb();
  const user = db
    .prepare(
      'SELECT id, username, email, avatar_color, bio, is_online, last_seen FROM users WHERE id = ?'
    )
    .get(req.params.id);

  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ user });
});

// PUT /api/users/profile
router.put('/profile', authenticateToken, (req, res) => {
  const { bio, avatar_color } = req.body;
  const db = getDb();

  db.prepare('UPDATE users SET bio = ?, avatar_color = ? WHERE id = ?').run(
    bio ?? '',
    avatar_color ?? '#5b8dee',
    req.user.id
  );

  const user = db
    .prepare('SELECT id, username, email, avatar_color, bio, is_online FROM users WHERE id = ?')
    .get(req.user.id);

  res.json({ user });
});

module.exports = router;
