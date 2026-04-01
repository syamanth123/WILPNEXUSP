const { Pool } = require('pg');
require('dotenv').config();

// Chunking Logic (from IngestionService)
function chunkText(text, chunkSize, overlap) {
    if (!text) return [];
    const chunks = [];
    let start = 0;
    while (start < text.length) {
      const end = Math.min(start + chunkSize, text.length);
      chunks.push(text.slice(start, end));
      start += (chunkSize - overlap);
    }
    return chunks;
}

async function run() {
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL not found.');
    process.exit(1);
  }

  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
  });

  try {
    console.log('Fetching KB items needing chunking...');
    
    // Fetch items that have content but no chunks (or check all)
    // We will just process all items that have parsed_content
    const res = await pool.query(`
        SELECT id, title, parsed_content, chapters, workspace 
        FROM knowledge_base 
        WHERE parsed_content IS NOT NULL AND parsed_content != ''
    `);

    console.log(`Found ${res.rows.length} KB items with content.`);

    for (const row of res.rows) {
        console.log(`Processing: ${row.title} (${row.id})`);
        
        // 1. Generate chunks
        const chunks = chunkText(row.parsed_content, 1000, 200);
        console.log(`  -> Generated ${chunks.length} chunks.`);

        if (chunks.length === 0) continue;

        // 2. Clear existing chunks for this KB
        await pool.query('DELETE FROM knowledge_base_chunks WHERE kb_id = $1', [row.id]);

        // 3. Insert new chunks
        // Use a transaction or batch insert potentially, but loop is fine for script
        for (let i = 0; i < chunks.length; i++) {
            const chunkContent = chunks[i];
            const metadata = {
                title: row.title,
                workspace: row.workspace,
                chunkIndex: i,
                chapter: 'General' // simplified
            };

            await pool.query(
                `INSERT INTO knowledge_base_chunks (kb_id, content, chunk_index, metadata)
                 VALUES ($1, $2, $3, $4)`,
                [row.id, chunkContent, i, JSON.stringify(metadata)]
            );
        }
    }

    console.log('Chunk population complete.');

  } catch (err) {
    console.error('Error populating chunks:', err);
  } finally {
    await pool.end();
  }
}

run();
