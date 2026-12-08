// Vercel serverless function: stores one Bahin house (as JSON) per device id in MySQL.
const mysql = require('mysql2/promise');
let pool;
const db = () => pool || (pool = mysql.createPool({ uri: process.env.DATABASE_URL, ssl: { rejectUnauthorized: true }, connectionLimit: 3 }));

module.exports = async (req, res) => {
  const id = String(req.query.id || '').replace(/[^a-z0-9]/gi, '').slice(0, 32);
  if (!id) return res.status(400).json({ error: 'Missing id' });
  try {
    if (req.method === 'GET') {
      const [rows] = await db().query('SELECT data FROM houses WHERE id = ?', [id]);
      return res.status(200).json(rows.length ? rows[0].data : null);
    }
    if (req.method === 'PUT') {
      const d = req.body;
      if (!d || typeof d !== 'object' || !d.name || !Array.isArray(d.members)) return res.status(400).json({ error: 'Invalid house' });
      await db().query('INSERT INTO houses (id, data) VALUES (?, ?) ON DUPLICATE KEY UPDATE data = VALUES(data)', [id, JSON.stringify(d)]);
      return res.status(204).end();
    }
    if (req.method === 'DELETE') {
      await db().query('DELETE FROM houses WHERE id = ?', [id]);
      return res.status(204).end();
    }
    res.setHeader('Allow', 'GET, PUT, DELETE');
    return res.status(405).end();
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Database error' });
  }
};
