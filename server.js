const express = require('express');
const { Pool } = require('pg');
const { DatabaseSync } = require('node:sqlite');
const bcrypt = require('bcryptjs');
const path = require('path');

// Пароль PostgreSQL можно передать через переменную окружения TECHSHOP_DB_PASSWORD.
const pool = new Pool({
  host: 'localhost',
  port: 5432,
  database: 'demo',
  user: 'postgres',
  password: process.env.TECHSHOP_DB_PASSWORD || 'ВАШ_ПАРОЛЬ'
});
let sqlite = null;

// Если PostgreSQL не настроен, используем файл SQLite для локального запуска.
function query(sql, params = []) {
  if (!sqlite) return pool.query(sql, params);
  const statement = sqlite.prepare(sql.replace(/\$(\d+)/g, '?$1'));
  if (/^\s*SELECT\b/i.test(sql) || /\bRETURNING\b/i.test(sql))
    return { rows: statement.all(...params) };
  const result = statement.run(...params);
  return { rows: [], rowCount: Number(result.changes) };
}

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Таблица создаётся сама при запуске, если её ещё нет
async function initDb() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        login TEXT UNIQUE NOT NULL,
        type TEXT,
        pass_hash TEXT NOT NULL,
        created_at TIMESTAMPTZ DEFAULT now()
      )`);
    console.log('База PostgreSQL подключена, таблица users готова');
  } catch (e) {
    await pool.end().catch(() => {});
    sqlite = new DatabaseSync(path.join(__dirname, 'techshop.sqlite'));
    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        login TEXT UNIQUE NOT NULL,
        type TEXT,
        pass_hash TEXT NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      )`);
    console.log('PostgreSQL недоступен; локальная база SQLite сохранит аккаунты в techshop.sqlite');
  }
}

// Регистрация -> INSERT в PostgreSQL
app.post('/api/register', async (req, res) => {
  try {
    const { name, login, type, pass } = req.body;
    if (!name || !login || !pass || pass.length < 6)
      return res.status(400).json({ error: 'Заполните все поля (пароль от 6 символов)' });
    const hash = await bcrypt.hash(pass, 10);
    const r = await query(
      'INSERT INTO users (name, login, type, pass_hash) VALUES ($1,$2,$3,$4) RETURNING id, name, login',
      [name, login, type || null, hash]
    );
    res.json(r.rows[0]);
  } catch (e) {
    if (e.code === '23505' || e.code === 'ERR_SQLITE_CONSTRAINT_UNIQUE')
      return res.status(400).json({ error: 'Этот номер/e-mail уже зарегистрирован' });
    console.error(e);
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// Вход -> SELECT из PostgreSQL
app.post('/api/login', async (req, res) => {
  try {
    const { login, pass } = req.body;
    const r = await query('SELECT * FROM users WHERE login = $1', [login]);
    const u = r.rows[0];
    if (!u || !(await bcrypt.compare(pass, u.pass_hash)))
      return res.status(400).json({ error: 'Неверный номер/e-mail или пароль' });
    res.json({ id: u.id, name: u.name, login: u.login });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

initDb()
  .then(() => app.listen(3000, () => console.log('Сайт: http://localhost:3000')))
  .catch(e => {
    console.error('Не удалось подключиться к PostgreSQL:', e.message);
    process.exit(1);
  });
