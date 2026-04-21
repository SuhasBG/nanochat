const request = require('supertest');
const path = require('path');
const fs = require('fs');

process.env.DB_PATH = path.join(__dirname, '../data/test-msgs.db');

const { initDb, closeDb } = require('../src/db/database');
const { createApp } = require('../src/index');

let app, tokenA, tokenB, tokenC, userA, userB, conversationId;

beforeAll(async () => {
  await initDb();
  app = createApp();

  const rA = await request(app)
    .post('/api/auth/register')
    .send({ username: 'msg_alice', email: 'msg_alice@test.com', password: 'secret123' });
  tokenA = rA.body.token;
  userA = rA.body.user;

  const rB = await request(app)
    .post('/api/auth/register')
    .send({ username: 'msg_bob', email: 'msg_bob@test.com', password: 'secret123' });
  tokenB = rB.body.token;
  userB = rB.body.user;

  const rC = await request(app)
    .post('/api/auth/register')
    .send({ username: 'msg_charlie', email: 'msg_charlie@test.com', password: 'secret123' });
  tokenC = rC.body.token;

  const conv = await request(app)
    .post('/api/conversations/dm')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ userId: userB.id });
  conversationId = conv.body.conversation.id;
});

afterAll(() => {
  closeDb();
  if (fs.existsSync(process.env.DB_PATH)) fs.unlinkSync(process.env.DB_PATH);
});

describe('POST /api/messages/:conversationId', () => {
  it('sends a message successfully → 201', async () => {
    const res = await request(app)
      .post(`/api/messages/${conversationId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ content: 'Hello Bob!' });

    expect(res.status).toBe(201);
    expect(res.body.message.content).toBe('Hello Bob!');
    expect(res.body.message.sender_id).toBe(userA.id);
    expect(res.body.message.sender_username).toBe('msg_alice');
    expect(res.body.message).toHaveProperty('id');
    expect(res.body.message).toHaveProperty('created_at');
  });

  it('both members can send messages', async () => {
    const res = await request(app)
      .post(`/api/messages/${conversationId}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ content: 'Hi Alice!' });

    expect(res.status).toBe(201);
    expect(res.body.message.sender_id).toBe(userB.id);
  });

  it('rejects whitespace-only content → 400', async () => {
    const res = await request(app)
      .post(`/api/messages/${conversationId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ content: '   ' });

    expect(res.status).toBe(400);
  });

  it('rejects missing content → 400', async () => {
    const res = await request(app)
      .post(`/api/messages/${conversationId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({});

    expect(res.status).toBe(400);
  });

  it('rejects non-member send → 403', async () => {
    const res = await request(app)
      .post(`/api/messages/${conversationId}`)
      .set('Authorization', `Bearer ${tokenC}`)
      .send({ content: 'I am not in this chat' });

    expect(res.status).toBe(403);
  });

  it('requires auth → 401', async () => {
    const res = await request(app)
      .post(`/api/messages/${conversationId}`)
      .send({ content: 'No auth' });

    expect(res.status).toBe(401);
  });
});

describe('GET /api/messages/:conversationId', () => {
  it('fetches messages in chronological order', async () => {
    const res = await request(app)
      .get(`/api/messages/${conversationId}`)
      .set('Authorization', `Bearer ${tokenA}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.messages)).toBe(true);
    expect(res.body.messages.length).toBeGreaterThan(0);
    const times = res.body.messages.map((m) => new Date(m.created_at).getTime());
    for (let i = 1; i < times.length; i++) {
      expect(times[i]).toBeGreaterThanOrEqual(times[i - 1]);
    }
  });

  it('respects limit query parameter', async () => {
    for (let i = 0; i < 5; i++) {
      await request(app)
        .post(`/api/messages/${conversationId}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ content: `Batch msg ${i}` });
    }

    const res = await request(app)
      .get(`/api/messages/${conversationId}?limit=3`)
      .set('Authorization', `Bearer ${tokenA}`);

    expect(res.status).toBe(200);
    expect(res.body.messages.length).toBeLessThanOrEqual(3);
  });

  it('supports pagination with before param', async () => {
    const all = await request(app)
      .get(`/api/messages/${conversationId}`)
      .set('Authorization', `Bearer ${tokenA}`);

    const firstId = all.body.messages[0].id;

    const paged = await request(app)
      .get(`/api/messages/${conversationId}?before=${firstId + 1}&limit=50`)
      .set('Authorization', `Bearer ${tokenA}`);

    expect(paged.status).toBe(200);
    expect(paged.body.messages.every((m) => m.id < firstId + 1)).toBe(true);
  });

  it('rejects non-member fetch → 403', async () => {
    const res = await request(app)
      .get(`/api/messages/${conversationId}`)
      .set('Authorization', `Bearer ${tokenC}`);

    expect(res.status).toBe(403);
  });

  it('requires auth → 401', async () => {
    const res = await request(app).get(`/api/messages/${conversationId}`);
    expect(res.status).toBe(401);
  });
});
