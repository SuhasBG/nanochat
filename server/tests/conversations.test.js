const request = require('supertest');
const path = require('path');
const fs = require('fs');

process.env.DB_PATH = path.join(__dirname, '../data/test-conv.db');

const { initDb, closeDb } = require('../src/db/database');
const { createApp } = require('../src/index');

let app, tokenA, tokenB, userA, userB;

beforeAll(async () => {
  await initDb();
  app = createApp();

  const rA = await request(app)
    .post('/api/auth/register')
    .send({ username: 'conv_alice', email: 'conv_alice@test.com', password: 'secret123' });
  tokenA = rA.body.token;
  userA = rA.body.user;

  const rB = await request(app)
    .post('/api/auth/register')
    .send({ username: 'conv_bob', email: 'conv_bob@test.com', password: 'secret123' });
  tokenB = rB.body.token;
  userB = rB.body.user;
});

afterAll(() => {
  closeDb();
  if (fs.existsSync(process.env.DB_PATH)) fs.unlinkSync(process.env.DB_PATH);
});

describe('POST /api/conversations/dm', () => {
  it('creates a DM between two users → 201', async () => {
    const res = await request(app)
      .post('/api/conversations/dm')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ userId: userB.id });

    expect(res.status).toBe(201);
    expect(res.body.conversation.is_group).toBe(0);
    expect(res.body.conversation.members).toHaveLength(2);
    expect(res.body.conversation.other_user.id).toBe(userB.id);
  });

  it('returns existing DM on repeat call (idempotent)', async () => {
    const r1 = await request(app)
      .post('/api/conversations/dm')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ userId: userB.id });
    const r2 = await request(app)
      .post('/api/conversations/dm')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ userId: userB.id });

    expect(r1.body.conversation.id).toBe(r2.body.conversation.id);
  });

  it('rejects missing userId → 400', async () => {
    const res = await request(app)
      .post('/api/conversations/dm')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({});

    expect(res.status).toBe(400);
  });

  it('requires auth → 401', async () => {
    const res = await request(app)
      .post('/api/conversations/dm')
      .send({ userId: userB.id });

    expect(res.status).toBe(401);
  });
});

describe('GET /api/conversations', () => {
  it('returns conversation list for authenticated user', async () => {
    const res = await request(app)
      .get('/api/conversations')
      .set('Authorization', `Bearer ${tokenA}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.conversations)).toBe(true);
    expect(res.body.conversations.length).toBeGreaterThan(0);
    expect(res.body.conversations[0]).toHaveProperty('unread_count');
  });

  it('requires auth → 401', async () => {
    const res = await request(app).get('/api/conversations');
    expect(res.status).toBe(401);
  });
});

describe('POST /api/conversations/group', () => {
  it('creates a group chat → 201', async () => {
    const res = await request(app)
      .post('/api/conversations/group')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ name: 'Dev Team', memberIds: [userB.id] });

    expect(res.status).toBe(201);
    expect(res.body.conversation.is_group).toBe(1);
    expect(res.body.conversation.name).toBe('Dev Team');
    expect(res.body.conversation.members.length).toBeGreaterThanOrEqual(2);
  });

  it('rejects missing name → 400', async () => {
    const res = await request(app)
      .post('/api/conversations/group')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ memberIds: [userB.id] });

    expect(res.status).toBe(400);
  });
});

describe('GET /api/conversations/:id', () => {
  let convId;

  beforeAll(async () => {
    const res = await request(app)
      .post('/api/conversations/dm')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ userId: userB.id });
    convId = res.body.conversation.id;
  });

  it('returns conversation details for a member', async () => {
    const res = await request(app)
      .get(`/api/conversations/${convId}`)
      .set('Authorization', `Bearer ${tokenA}`);

    expect(res.status).toBe(200);
    expect(res.body.conversation.id).toBe(convId);
  });

  it('rejects non-member access → 403', async () => {
    const rC = await request(app)
      .post('/api/auth/register')
      .send({ username: 'conv_charlie', email: 'conv_charlie@test.com', password: 'secret123' });

    const res = await request(app)
      .get(`/api/conversations/${convId}`)
      .set('Authorization', `Bearer ${rC.body.token}`);

    expect(res.status).toBe(403);
  });
});
