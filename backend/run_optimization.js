const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
require('dotenv').config();

const sqlFilePath = path.join(__dirname, 'sql', '004_optimize_ai_tables.sql');

async function run() {
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL not found in environment variables.');
    process.exit(1);
  }

  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
  });

  try {
    const sql = fs.readFileSync(sqlFilePath, 'utf8');
    console.log('Executing SQL script:', sqlFilePath);
    
    // Split by semicolons if needed, but pg can often execute a block.
    // However, some extensions like creating extensions need separate transactions or specific handling.
    // The pg driver usually handles multiple statements in one query call.
    
    // await pool.query(sql);
    // console.log('SQL script executed successfully.');
    
    const kbCount = await pool.query('SELECT count(*) FROM knowledge_base');
    const chunkCount = await pool.query('SELECT count(*) FROM knowledge_base_chunks');
    console.log('KB Files:', kbCount.rows[0].count);
    console.log('KB Chunks:', chunkCount.rows[0].count);

  } catch (err) {
    console.error('Error executing SQL script:', err);
  } finally {
    await pool.end();
  }
}

run();
