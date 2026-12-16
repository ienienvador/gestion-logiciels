const db = require('../config/db');

const FichesModel = {
  async findAll({ search, categoryId, page = 1, limit = 50 } = {}) {
    const offset = (page - 1) * limit;
    const conditions = [];
    const params = [];
    let paramIndex = 1;

    if (search) {
      conditions.push(`(f.name ILIKE $${paramIndex} OR f.description ILIKE $${paramIndex})`);
      params.push(`%${search}%`);
      paramIndex++;
    }

    if (categoryId) {
      conditions.push(`f.category_id = $${paramIndex}`);
      params.push(categoryId);
      paramIndex++;
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countQuery = `SELECT COUNT(*) FROM fiches f ${whereClause}`;
    const { rows: countRows } = await db.query(countQuery, params);
    const total = parseInt(countRows[0].count, 10);

    const dataQuery = `
      SELECT f.*, c.name AS category_name, c.color AS category_color
      FROM fiches f
      LEFT JOIN categories c ON f.category_id = c.id
      ${whereClause}
      ORDER BY f.created_at DESC
      LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
    `;
    params.push(limit, offset);
    const { rows } = await db.query(dataQuery, params);

    return { rows, total, page, limit };
  },

  async findById(id) {
    const { rows } = await db.query(
      `SELECT f.*, c.name AS category_name, c.color AS category_color
       FROM fiches f
       LEFT JOIN categories c ON f.category_id = c.id
       WHERE f.id = $1`,
      [id]
    );
    return rows[0] || null;
  },

  async upsert({ id, name, description, download_link, image_url, version, category_id }) {
    if (id) {
      const { rows } = await db.query(
        `INSERT INTO fiches (id, name, description, download_link, image_url, version, category_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name,
           description = EXCLUDED.description,
           download_link = EXCLUDED.download_link,
           image_url = EXCLUDED.image_url,
           version = EXCLUDED.version,
           category_id = EXCLUDED.category_id,
           updated_at = NOW()
         RETURNING *`,
        [id, name, description, download_link, image_url, version || null, category_id || null]
      );
      await db.syncSequence('fiches');
      return rows[0];
    }
    const { rows } = await db.query(
      `INSERT INTO fiches (name, description, download_link, image_url, version, category_id)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [name, description, download_link, image_url, version || null, category_id || null]
    );
    return rows[0];
  },

  async create(data) {
    return this.upsert(data);
  },

  async update(id, { name, description, download_link, image_url, version, category_id }) {
    const fields = [];
    const params = [];
    let paramIndex = 1;

    if (name !== undefined) { fields.push(`name = $${paramIndex++}`); params.push(name); }
    if (description !== undefined) { fields.push(`description = $${paramIndex++}`); params.push(description); }
    if (download_link !== undefined) { fields.push(`download_link = $${paramIndex++}`); params.push(download_link); }
    if (image_url !== undefined) { fields.push(`image_url = $${paramIndex++}`); params.push(image_url); }
    if (version !== undefined) { fields.push(`version = $${paramIndex++}`); params.push(version); }
    if (category_id !== undefined) { fields.push(`category_id = $${paramIndex++}`); params.push(category_id); }

    if (fields.length === 0) return null;

    fields.push(`updated_at = NOW()`);
    params.push(id);

    const { rows } = await db.query(
      `UPDATE fiches SET ${fields.join(', ')} WHERE id = $${paramIndex} RETURNING *`,
      params
    );
    return rows[0] || null;
  },

  async delete(id) {
    const { rowCount } = await db.query('DELETE FROM fiches WHERE id = $1', [id]);
    return rowCount > 0;
  },
};

module.exports = FichesModel;
