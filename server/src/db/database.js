/**
 * database.js — sql.js (pure WASM, no native binaries)
 *
 * sql.js requires a one-time async init. We store the resolved SQL
 * constructor synchronously after the first await so all subsequent
 * calls are synchronous like better-sqlite3.
 *
 * Usage:
 *   const { initDb, getDb, closeDb } = require('./database');
 *   await initDb();          // call once at server startup
 *   const db = getDb();      // synchronous from here on
 *   db.prepare(sql).get(...) // better-sqlite3–compatible API
 */

const path = require('path');
const fs = require('fs');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '../../data/nanochat.db');

let sqlJs = null;   // the sql.js module (after async init)
let rawDb = null;   // the sql.js Database instance
let dbProxy = null; // the facade returned by getDb()

// ── Async initialiser (call once at boot) ────────────────────────────────────

async function initDb() {
  if (rawDb) return dbProxy; // already initialised

  // Resolve and run the async sql.js factory
  const initSqlJs = require('sql.js');
  sqlJs = await initSqlJs();

  const dataDir = path.dirname(DB_PATH);
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

  if (fs.existsSync(DB_PATH)) {
    const buf = fs.readFileSync(DB_PATH);
    rawDb = new sqlJs.Database(buf);
  } else {
    rawDb = new sqlJs.Database();
  }

  rawDb.run('PRAGMA foreign_keys = ON;');
  _initSchema();
  _persist();

  dbProxy = _createProxy();
  return dbProxy;
}

// ── Synchronous getter (must call initDb first) ───────────────────────────────

function getDb() {
  if (!dbProxy) {
    // Fallback: synchronous boot (blocks; only used in tests via beforeAll)
    throw new Error('DB not initialised — call await initDb() first');
  }
  return dbProxy;
}

// ── Persistence ───────────────────────────────────────────────────────────────

function _persist() {
  if (!rawDb) return;
  const data = rawDb.export();
  const buf = Buffer.from(data);
  const dataDir = path.dirname(DB_PATH);
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(DB_PATH, buf);
}

// ── Schema ────────────────────────────────────────────────────────────────────

function _initSchema() {
  rawDb.run(`
    CREATE TABLE IF NOT EXISTS users (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      username     TEXT UNIQUE NOT NULL,
      email        TEXT UNIQUE NOT NULL,
      password     TEXT NOT NULL,
      avatar_color TEXT DEFAULT '#5b8dee',
      bio          TEXT DEFAULT '',
      is_online    INTEGER DEFAULT 0,
      last_seen    TEXT,
      created_at   TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS conversations (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      name         TEXT,
      is_group     INTEGER DEFAULT 0,
      avatar_color TEXT DEFAULT '#5b8dee',
      created_by   INTEGER,
      created_at   TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (created_by) REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS conversation_members (
      conversation_id INTEGER,
      user_id         INTEGER,
      joined_at       TEXT DEFAULT (datetime('now')),
      PRIMARY KEY (conversation_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS messages (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL,
      sender_id       INTEGER NOT NULL,
      content         TEXT NOT NULL,
      message_type    TEXT DEFAULT 'text',
      is_edited       INTEGER DEFAULT 0,
      created_at      TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS message_reads (
      message_id INTEGER,
      user_id    INTEGER,
      read_at    TEXT DEFAULT (datetime('now')),
      PRIMARY KEY (message_id, user_id)
    );
  `);
}

// ── better-sqlite3–compatible API facade ─────────────────────────────────────

function _rowToObj(columns, values) {
  const obj = {};
  columns.forEach((c, i) => { obj[c] = values[i]; });
  return obj;
}

function _execGet(sql, params) {
  const stmt = rawDb.prepare(sql);
  stmt.bind(params);
  if (stmt.step()) {
    const row = _rowToObj(stmt.getColumnNames(), stmt.get());
    stmt.free();
    return row;
  }
  stmt.free();
  return undefined;
}

function _execAll(sql, params) {
  const stmt = rawDb.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) {
    rows.push(_rowToObj(stmt.getColumnNames(), stmt.get()));
  }
  stmt.free();
  return rows;
}

function _execRun(sql, params) {
  const stmt = rawDb.prepare(sql);
  stmt.bind(params);
  stmt.step();
  stmt.free();
  const idResult = rawDb.exec('SELECT last_insert_rowid()');
  const lastInsertRowid = idResult[0]?.values[0]?.[0] ?? null;
  _persist();
  return { lastInsertRowid };
}

function _prepare(sql) {
  return {
    get:  (...args) => _execGet(sql, args.flat()),
    all:  (...args) => _execAll(sql, args.flat()),
    run:  (...args) => _execRun(sql, args.flat()),
  };
}

function _createProxy() {
  return {
    prepare: _prepare,
    exec: (sql) => { rawDb.run(sql); _persist(); },
  };
}

// ── Cleanup ───────────────────────────────────────────────────────────────────

function closeDb() {
  if (rawDb) {
    _persist();
    rawDb.close();
    rawDb = null;
    dbProxy = null;
  }
}

module.exports = { initDb, getDb, closeDb };
