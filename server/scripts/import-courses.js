const path = require('node:path');
const fs = require('node:fs/promises');
const mysql = require('mysql2/promise');

require('dotenv').config({
  path: path.join(__dirname, '..', '.env'),
});

async function main() {
  const filePath = path.join(__dirname, '..', '..', 'data', 'uf-courses.json');

  const catalog = JSON.parse(await fs.readFile(filePath, 'utf8'));

  if (
    catalog.institution !== 'University of Florida' ||
    typeof catalog.catalog_year !== 'string' ||
    !catalog.catalog_year.trim() ||
    catalog.catalog_year.length > 16 ||
    !Array.isArray(catalog.courses) ||
    catalog.courses.length === 0
  ) {
    throw new Error('Invalid UF course catalog.');
  }

  // Validate every course before changing the database.
  const codes = new Set();

  for (const course of catalog.courses) {
    const limits = {
      code: 16,
      title: 512,
      credits: 120,
    };

    for (const [field, limit] of Object.entries(limits)) {
      if (
        typeof course[field] !== 'string' ||
        !course[field].trim() ||
        course[field].length > limit
      ) {
        throw new Error(`Invalid ${field} for course ${course.code}`);
      }
    }

    for (const field of ['description', 'details']) {
      if (
        typeof course[field] !== 'string' ||
        Buffer.byteLength(course[field], 'utf8') > 65535
      ) {
        throw new Error(`Invalid ${field} for course ${course.code}`);
      }
    }

    const normalizedCode = course.code.trim().toUpperCase();

    if (codes.has(normalizedCode)) {
      throw new Error(`Duplicate course code: ${normalizedCode}`);
    }

    codes.add(normalizedCode);
  }

  const connection = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    charset: 'utf8mb4',
  });

  try {
    await connection.beginTransaction();

    for (const course of catalog.courses) {
      await connection.execute(
        `INSERT INTO courses (
           institution_code,
           course_code,
           title,
           credits,
           description,
           details,
           catalog_year
         )
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           title = VALUES(title),
           credits = VALUES(credits),
           description = VALUES(description),
           details = VALUES(details),
           catalog_year = VALUES(catalog_year)`,
        [
          'UF',
          course.code.trim().toUpperCase(),
          course.title,
          course.credits,
          course.description,
          course.details,
          catalog.catalog_year,
        ],
      );
    }

    await connection.commit();

    console.log(
      `Successfully imported or refreshed ${catalog.courses.length} UF courses.`,
    );
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error('Course import failed:', error.message);
  process.exitCode = 1;
});
