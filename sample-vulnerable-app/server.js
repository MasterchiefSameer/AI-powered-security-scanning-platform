const express = require('express');
const { exec } = require('child_process');
const { Pool } = require('pg');

const app = express();
const pool = new Pool({
  connectionString: 'postgres://postgres:devpassword123@localhost:5432/demo',
});

// Intentional hardcoded secret / API key for Semgrep + secretRedactor testing
const STRIPE_API_KEY = 'sk-live-1234567890abcdef123456';
const JWT_SECRET = 'super-secret-dev-jwt-key-999';

// Intentional SQL Injection (string concatenation in query)
app.get('/api/users', async (req, res) => {
  const username = req.query.username || '';
  const query = "SELECT id, username, email FROM users WHERE username = '" + username + "'";
  const result = await pool.query(query);
  res.json({ users: result.rows, keyConfigured: Boolean(STRIPE_API_KEY && JWT_SECRET) });
});

// Intentional Command Injection (child_process.exec with user input)
app.get('/api/ping', (req, res) => {
  const host = req.query.host || '127.0.0.1';
  exec('ping -c 1 ' + host, (err, stdout, stderr) => {
    if (err) {
      return res.status(500).json({ error: stderr || err.message });
    }
    return res.json({ output: stdout });
  });
});

app.listen(4000, () => {
  console.log('Sample vulnerable app listening on port 4000');
});
