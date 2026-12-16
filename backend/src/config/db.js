const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT, 10) || 5432,
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  database: process.env.DB_NAME || 'gestion_logiciels',
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
  // Erreur sur une connexion idle : on la loggue sans tuer le serveur,
  // le pool recréera une connexion à la demande.
  console.error('Unexpected error on idle client:', err.message);
});

async function query(text, params) {
  const start = Date.now();
  const res = await pool.query(text, params);
  const duration = Date.now() - start;
  if (process.env.NODE_ENV === 'development') {
    console.log('Executed query', { text: text.slice(0, 80), duration, rows: res.rowCount });
  }
  return res;
}

async function getClient() {
  const client = await pool.connect();
  return client;
}

// Réaligne la séquence d'une table après un import avec ids explicites,
// pour éviter les collisions de clé sur les insertions suivantes.
async function syncSequence(table) {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(table)) {
    throw new Error(`Nom de table invalide: ${table}`);
  }
  const { rows } = await query(`SELECT pg_get_serial_sequence($1, 'id') AS seq`, [table]);
  const seq = rows[0] && rows[0].seq;
  if (!seq) return;
  const seqName = seq.split('.').pop();
  // NB : $1 est passé deux fois (regclass pour setval, text pour pg_sequences)
  // pour éviter le conflit de types "inconsistent types deduced".
  await query(
    `SELECT setval($1::regclass,
       GREATEST(
         (SELECT COALESCE(MAX(id), 1) FROM ${table}),
         (SELECT COALESCE(last_value, 1) FROM pg_sequences
          WHERE schemaname = 'public'
            AND sequencename = $2)
       ))`,
    [seq, seqName]
  );
}

module.exports = { pool, query, getClient, syncSequence };
