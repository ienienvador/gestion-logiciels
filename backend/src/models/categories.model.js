const db = require('../config/db');

const CategoriesModel = {
  async findAll() {
    const { rows } = await db.query('SELECT * FROM categories ORDER BY name ASC');
    return rows;
  },

  async findById(id) {
    const { rows } = await db.query('SELECT * FROM categories WHERE id = $1', [id]);
    return rows[0] || null;
  },

  async upsert({ id, name, color }) {
    if (id) {
      const { rows } = await db.query(
        `INSERT INTO categories (id, name, color) VALUES ($1, $2, $3)
         ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, color = EXCLUDED.color
         RETURNING *`,
        [id, name, color]
      );
      await db.syncSequence('categories');
      return rows[0];
    }
    const { rows } = await db.query(
      'INSERT INTO categories (name, color) VALUES ($1, $2) RETURNING *',
      [name, color]
    );
    return rows[0];
  },

  async create(data) {
    return this.upsert(data);
  },

  async update(id, { name, color }) {
    const { rows } = await db.query(
      'UPDATE categories SET name = $1, color = $2 WHERE id = $3 RETURNING *',
      [name, color, id]
    );
    return rows[0] || null;
  },

  async delete(id) {
    // Retire la catégorie des fiches (colonne unique héritée + tableau multi-catégories)
    await db.query('UPDATE fiches SET category_id = NULL WHERE category_id = $1', [id]);
    await db.query(
      `UPDATE fiches SET category_ids = array_remove(category_ids, $1) WHERE $1 = ANY(category_ids)`,
      [id]
    );
    const { rowCount } = await db.query('DELETE FROM categories WHERE id = $1', [id]);
    return rowCount > 0;
  },
};

module.exports = CategoriesModel;
