const { deleteHouse, getHouse, saveHouse } = require('../src/houseRepository');

module.exports = async (req, res) => {
  const id = String(req.query.id || '').replace(/[^a-z0-9]/gi, '').slice(0, 32);
  if (!id) return res.status(400).json({ error: 'Missing id' });
  try {
    if (req.method === 'GET') {
      return res.status(200).json(await getHouse(id));
    }
    if (req.method === 'PUT') {
      const d = req.body;
      if (!d || typeof d !== 'object' || !d.name || !Array.isArray(d.members)) return res.status(400).json({ error: 'Invalid house' });
      await saveHouse(id, d);
      return res.status(204).end();
    }
    if (req.method === 'DELETE') {
      await deleteHouse(id);
      return res.status(204).end();
    }
    res.setHeader('Allow', 'GET, PUT, DELETE');
    return res.status(405).end();
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Database error' });
  }
};
