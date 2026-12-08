const { getPool } = require('./database');

async function getHouse(id) {
  const [rows] = await getPool().query('SELECT data FROM houses WHERE id = ?', [id]);
  return rows.length ? rows[0].data : null;
}

async function saveHouse(id, data) {
  await getPool().query(
    'INSERT INTO houses (id, data) VALUES (?, ?) ON DUPLICATE KEY UPDATE data = VALUES(data)',
    [id, JSON.stringify(data)],
  );
}

async function deleteHouse(id) {
  await getPool().query('DELETE FROM houses WHERE id = ?', [id]);
}

module.exports = { deleteHouse, getHouse, saveHouse };