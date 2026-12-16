require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const fs = require('fs');
const path = require('path');
const db = require('../src/config/db');

async function migrate() {
  const dataDir = path.join(__dirname, '..', 'data');
  const files = fs.readdirSync(dataDir).filter(f => f.startsWith('fiches_logiciels_') && f.endsWith('.json'));

  if (files.length === 0) {
    console.log('Aucun fichier d\'export trouvé dans /data');
    console.log('Placez un fichier fiches_logiciels_YYYY-MM-DD.json dans backend/data/');
    process.exit(0);
  }

  const filePath = path.join(dataDir, files[files.length - 1]);
  console.log(`Import depuis: ${filePath}`);

  const raw = fs.readFileSync(filePath, 'utf8');
  const data = JSON.parse(raw);

  const fiches = data.fiches || (Array.isArray(data) ? data : []);
  const categories = data.categories || [];

  const client = await db.getClient();

  try {
    await client.query('BEGIN');

    const catIdMap = {};

    if (categories.length > 0) {
      console.log(`Import de ${categories.length} catégories...`);
      for (const cat of categories) {
        const { rows } = await client.query(
          `INSERT INTO categories (id, name, color) VALUES ($1, $2, $3)
           ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, color = EXCLUDED.color
           RETURNING id`,
          [cat.id, cat.name, cat.color]
        );
        catIdMap[cat.id] = rows[0].id;
      }
    }

    if (fiches.length > 0) {
      console.log(`Import de ${fiches.length} fiches...`);
      for (const f of fiches) {
        const categoryId = f.categoryId || f.category_id;
        await client.query(
          `INSERT INTO fiches (id, name, description, download_link, image_url, version, category_id, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT (id) DO UPDATE SET
             name = EXCLUDED.name,
             description = EXCLUDED.description,
             download_link = EXCLUDED.download_link,
             image_url = EXCLUDED.image_url,
             version = EXCLUDED.version,
             category_id = EXCLUDED.category_id`,
          [
            f.id,
            f.name || f.nom,
            f.description || f.desc,
            f.downloadLink || f.download_link || f.lien,
            f.imageUrl || f.image_url,
            f.version || null,
            categoryId || null,
            f.createdAt || f.created_at || new Date().toISOString(),
          ]
        );
      }
    }

    // Réaligner les séquences BIGSERIAL après un import avec ids explicites
    await client.query(
      `SELECT setval(pg_get_serial_sequence('fiches', 'id'), COALESCE((SELECT MAX(id) FROM fiches), 1))`
    );
    await client.query(
      `SELECT setval(pg_get_serial_sequence('categories', 'id'), COALESCE((SELECT MAX(id) FROM categories), 1))`
    );

    await client.query('COMMIT');
    console.log(`Migration terminée avec succès : ${fiches.length} fiches, ${categories.length} catégories`);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Erreur lors de la migration:', err);
    process.exit(1);
  } finally {
    client.release();
    await db.pool.end();
  }
}

migrate();
