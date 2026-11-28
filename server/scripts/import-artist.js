const path = require('node:path');
const mysql = require('mysql2/promise');

require('dotenv').config({
  path: path.join(__dirname, '..', '.env'),
  quiet: true,
});

const { importArtist } = require('../services/import-artist');

async function main() {
  const externalId = process.argv[2]?.trim().toLowerCase();
  const db = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    supportBigNumbers: true,
    bigNumberStrings: true,
  });

  try {
    const id = await importArtist(db, externalId);
    console.log(`Saved artist interest ${id}.`);
  } finally {
    await db.end();
  }
}

main().catch((error) => {
  console.error('Artist import failed:', error.message);
  process.exitCode = 1;
});