const request = require('supertest');
const path = require('path');
const fs = require('fs');
const { io: Client } = require('socket.io-client');

process.env.DB_PATH = path.join(__dirname, '../data/test-socket.db');

const { initDb, closeDb } = require('../src/db/database');
const { createApp, createServer } = require('../src/index');

const TEST_PORT = 3099;
let httpServer, app, tokenA, tokenB, userA, userB, conversationId;

function connectClient(token) {
  return new Promise((resolve, reject) => {
    const socket = Client(`http://localhost:${TEST_PORT}`, {
      auth: { token },
      transports: ['websocket'],
      reconnection: false,
    });
    const timer = setTimeout(() => {
      socket.disconnect();
      reject(new Error('Socket connection timed out'));
    }, 5000);
    socket.on('connect', () => { clearTimeout(timer); resolve(socket); });
    socket.on('connect_error', (err) => { clearTimeout(timer); reject(err); });
  });
}

beforeAll(async () => {
  await initDb();
  app = createApp();
  httpServer = createServer(app);
  await new Promise((resolve) => httpServer.listen(TEST_PORT, resolve));

  const rA = await request(app)
    .post('/api/auth/register')
    .send({ username: 'sock_alice', email: 'sock_alice@test.com', password: 'secret123' });
  tokenA = rA.body.token;
  userA = rA.body.user;

  const rB = await request(app)
    .post('/api/auth/register')
    .send({ username: 'sock_bob', email: 'sock_bob@test.com', password: 'secret123' });
  tokenB = rB.body.token;
  userB = rB.body.user;

  const conv = await request(app)
    .post('/api/conversations/dm')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ userId: userB.id });
  conversationId = conv.body.conversation.id;
});

afterAll(async () => {
  await new Promise((resolve) => httpServer.close(resolve));
  closeDb();
  if (fs.existsSync(process.env.DB_PATH)) fs.unlinkSync(process.env.DB_PATH);
});

// ─── Auth ─────────────────────────────────────────────────────────────────────

describe('Socket Authentication', () => {
  it('connects with a valid JWT', async () => {
    const socket = await connectClient(tokenA);
    expect(socket.connected).toBe(true);
    socket.disconnect();
  });

  it('rejects connection with no token', async () => {
    await expect(connectClient('')).rejects.toBeDefined();
  });

  it('rejects connection with invalid token', async () => {
    await expect(connectClient('bad.jwt.token')).rejects.toBeDefined();
  });
});

// ─── Messaging ────────────────────────────────────────────────────────────────

describe('Socket Messaging', () => {
  let clientA, clientB;

  beforeEach(async () => {
    clientA = await connectClient(tokenA);
    clientB = await connectClient(tokenB);
    await new Promise((r) => setTimeout(r, 150)); // let server auto-join rooms
  });

  afterEach(() => {
    if (clientA.connected) clientA.disconnect();
    if (clientB.connected) clientB.disconnect();
  });

  it('broadcasts new_message to conversation members', async () => {
    const received = new Promise((resolve, reject) => {
      clientB.on('new_message', resolve);
      setTimeout(() => reject(new Error('new_message timeout')), 3000);
    });

    clientA.emit('send_message', { conversationId, content: 'Hello via socket!' });

    const data = await received;
    expect(data.message.content).toBe('Hello via socket!');
    expect(data.message.sender_id).toBe(userA.id);
    expect(data.message.sender_username).toBe('sock_alice');
  });

  it('does not broadcast empty messages', (done) => {
    let received = false;
    clientB.on('new_message', () => { received = true; });
    clientA.emit('send_message', { conversationId, content: '' });
    setTimeout(() => {
      expect(received).toBe(false);
      done();
    }, 600);
  });

  it('broadcasts typing_start as user_typing', async () => {
    const received = new Promise((resolve, reject) => {
      clientB.on('user_typing', resolve);
      setTimeout(() => reject(new Error('user_typing timeout')), 3000);
    });

    clientA.emit('typing_start', { conversationId });
    const data = await received;
    expect(data.userId).toBe(userA.id);
    expect(data.username).toBe('sock_alice');
    expect(data.conversationId).toBe(conversationId);
  });

  it('broadcasts typing_stop as user_stop_typing', async () => {
    const received = new Promise((resolve, reject) => {
      clientB.on('user_stop_typing', resolve);
      setTimeout(() => reject(new Error('user_stop_typing timeout')), 3000);
    });

    clientA.emit('typing_stop', { conversationId });
    const data = await received;
    expect(data.userId).toBe(userA.id);
    expect(data.conversationId).toBe(conversationId);
  });
});

// ─── Presence ─────────────────────────────────────────────────────────────────

describe('Socket Presence', () => {
  it('broadcasts user_offline on disconnect', async () => {
    const clientA2 = await connectClient(tokenA);
    const observer = await connectClient(tokenB);
    await new Promise((r) => setTimeout(r, 150));

    const offlinePromise = new Promise((resolve, reject) => {
      observer.on('user_offline', (data) => {
        if (data.userId === userA.id) resolve(data);
      });
      setTimeout(() => reject(new Error('user_offline timeout')), 4000);
    });

    clientA2.disconnect();
    const data = await offlinePromise;
    expect(data.userId).toBe(userA.id);
    expect(data).toHaveProperty('lastSeen');
    observer.disconnect();
  });
});
