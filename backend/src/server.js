const app = require('./app');
const db = require('./config/db');

const PORT = parseInt(process.env.PORT, 10) || 4789;

async function initDatabase() {
  const createCategoriesTable = `
    CREATE TABLE IF NOT EXISTS categories (
      id          BIGSERIAL PRIMARY KEY,
      name        VARCHAR(100) NOT NULL UNIQUE,
      color       VARCHAR(7) NOT NULL DEFAULT '#3498db',
      created_at  TIMESTAMP WITH TIME ZONE DEFAULT NOW()
    );
  `;

  const createFichesTable = `
    CREATE TABLE IF NOT EXISTS fiches (
      id              BIGSERIAL PRIMARY KEY,
      name            VARCHAR(255) NOT NULL,
      description     TEXT NOT NULL,
      download_link   TEXT NOT NULL,
      image_url       TEXT,
      version         VARCHAR(50),
      category_id     BIGINT REFERENCES categories(id) ON DELETE SET NULL,
      category_ids    BIGINT[] NOT NULL DEFAULT '{}',
      created_at      TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
      updated_at      TIMESTAMP WITH TIME ZONE DEFAULT NOW()
    );
  `;

  const createIndex1 = `CREATE INDEX IF NOT EXISTS idx_fiches_category ON fiches(category_id);`;

  // Migrations incrémentales pour les bases existantes
  const migrations = [
    // image_url devient optionnelle (logo non obligatoire)
    `ALTER TABLE fiches ALTER COLUMN image_url DROP NOT NULL`,
    // multi-catégories : colonne tableau
    `ALTER TABLE fiches ADD COLUMN IF NOT EXISTS category_ids BIGINT[] NOT NULL DEFAULT '{}'`,
    // report de l'ancienne catégorie unique vers le tableau
    `UPDATE fiches SET category_ids = ARRAY[category_id]
       WHERE category_id IS NOT NULL AND category_ids = '{}'`,
  ];

  try {
    await db.query(createCategoriesTable);
    await db.query(createFichesTable);
    await db.query(createIndex1);
    for (const sql of migrations) {
      try {
        await db.query(sql);
      } catch (err) {
        // Migration déjà appliquée ou non applicable : on ignore
        console.warn(`Migration ignorée: ${err.message}`);
      }
    }
    console.log('Database tables initialized successfully');
  } catch (err) {
    console.error('Failed to initialize database:', err.message);
    throw err;
  }
}

async function start() {
  try {
    await db.query('SELECT 1');
    console.log('Database connected successfully');

    await initDatabase();

    const server = app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
      console.log(`Health check: http://localhost:${PORT}/api/health`);
      console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
    });

    // Arrêt propre : fermer le serveur HTTP puis le pool de connexions
    let shuttingDown = false;
    async function shutdown(signal) {
      if (shuttingDown) return;
      shuttingDown = true;
      console.log(`${signal} reçu, arrêt en cours...`);

      const forceExit = setTimeout(() => {
        console.error('Arrêt forcé après 10s');
        process.exit(1);
      }, 10000);
      forceExit.unref();

      server.close(async () => {
        try {
          await db.pool.end();
          console.log('Arrêt propre terminé');
          process.exit(0);
        } catch (err) {
          console.error('Erreur pendant l\'arrêt:', err.message);
          process.exit(1);
        }
      });
    }

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

start();
