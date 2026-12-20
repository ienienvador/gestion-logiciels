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
      // Le filtre inclut les fiches qui ont cette catégorie parmi plusieurs
      conditions.push(`$${paramIndex} = ANY(f.category_ids)`);
      params.push(categoryId);
      paramIndex++;
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countQuery = `SELECT COUNT(*) FROM fiches f ${whereClause}`;
    const { rows: countRows } = await db.query(countQuery, params);
    const total = parseInt(countRows[0].count, 10);

    const dataQuery = `
      SELECT *
      FROM fiches f
      ${whereClause}
      ORDER BY f.created_at DESC
      LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
    `;
    params.push(limit, offset);
    const { rows } = await db.query(dataQuery, params);

    return { rows, total, page, limit };
  },

  async findById(id) {
    const { rows } = await db.query('SELECT * FROM fiches WHERE id = $1', [id]);
    return rows[0] || null;
  },

  async upsert({ id, name, description, download_link, image_url, version, category_ids }) {
    // category_ids : toujours un tableau (multi-catégories)
    const catIds = Array.isArray(category_ids) ? category_ids : [];
    const firstCat = catIds.length > 0 ? catIds[0] : null;

    if (id) {
      const { rows } = await db.query(
        `INSERT INTO fiches (id, name, description, download_link, image_url, version, category_id, category_ids)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name,
           description = EXCLUDED.description,
           download_link = EXCLUDED.download_link,
           image_url = EXCLUDED.image_url,
           version = EXCLUDED.version,
           category_id = EXCLUDED.category_id,
           category_ids = EXCLUDED.category_ids,
           updated_at = NOW()
         RETURNING *`,
        [id, name, description, download_link, image_url || null, version || null, firstCat, catIds]
      );
      await db.syncSequence('fiches');
      return rows[0];
    }
    const { rows } = await db.query(
      `INSERT INTO fiches (name, description, download_link, image_url, version, category_id, category_ids)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [name, description, download_link, image_url || null, version || null, firstCat, catIds]
    );
    return rows[0];
  },

  async create(data) {
    return this.upsert(data);
  },

  async update(id, { name, description, download_link, image_url, version, category_ids }) {
    const fields = [];
    const params = [];
    let paramIndex = 1;

    if (name !== undefined) { fields.push(`name = $${paramIndex++}`); params.push(name); }
    if (description !== undefined) { fields.push(`description = $${paramIndex++}`); params.push(description); }
    if (download_link !== undefined) { fields.push(`download_link = $${paramIndex++}`); params.push(download_link); }
    if (image_url !== undefined) { fields.push(`image_url = $${paramIndex++}`); params.push(image_url || null); }
    if (version !== undefined) { fields.push(`version = $${paramIndex++}`); params.push(version); }
    if (category_ids !== undefined) {
      const catIds = Array.isArray(category_ids) ? category_ids : [];
      fields.push(`category_ids = $${paramIndex++}`); params.push(catIds);
      fields.push(`category_id = $${paramIndex++}`); params.push(catIds.length > 0 ? catIds[0] : null);
    }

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