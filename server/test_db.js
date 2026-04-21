const { initDb, getDb, closeDb } = require('./src/db/database');

(async () => {
  try {
    await initDb();
    console.log('initDb OK');
    const db = getDb();
    console.log('getDb OK');
    db.prepare("INSERT INTO users (username, email, password) VALUES (?, ?, ?)").run('test', 'test@t.com', 'hash');
    const u = db.prepare("SELECT * FROM users WHERE username = ?").get('test');
    console.log('Insert+Select OK:', u.username, u.email);
    const all = db.prepare("SELECT * FROM users").all();
    console.log('All users count:', all.length);
    closeDb();
    console.log('closeDb OK — ALL GOOD');
  } catch(e) {
    console.error('ERROR:', e.message);
    console.error(e.stack);
  }
})();
