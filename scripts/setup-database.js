const fs = require('node:fs/promises');
const path = require('node:path');
const mysql = require('mysql2/promise');

async function setupDatabase() {
  if (!process.env.DATABASE_URL) {
    throw new Error('Set DATABASE_URL before running the database setup.');
  }

  const schemaPath = path.join(__dirname, '..', 'database', 'schema.sql');
  const schema = await fs.readFile(schemaPath, 'utf8');
  const pool = mysql.createPool({
    uri: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: true },
    connectionLimit: 1,
  });

  try {
    await pool.query(schema);
    console.log('Database schema is ready.');
  } finally {
    await pool.end();
  }
}

setupDatabase().catch((error) => {
  console.error(`Database setup failed: ${error.message}`);
  process.exitCode = 1;
});