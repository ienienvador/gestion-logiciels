const { Router } = require('express');
const CategoriesModel = require('../models/categories.model');
const { validate, categorySchema, categoryCreateSchema } = require('../middleware/validate');

const router = Router();

router.get('/', async (_req, res, next) => {
  try {
    const categories = await CategoriesModel.findAll();
    res.json({ success: true, data: categories });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const category = await CategoriesModel.findById(parseInt(req.params.id, 10));
    if (!category) {
      return res.status(404).json({ success: false, error: 'Catégorie non trouvée' });
    }
    res.json({ success: true, data: category });
  } catch (err) {
    next(err);
  }
});

router.post('/', validate(categoryCreateSchema), async (req, res, next) => {
  try {
    const { id, name, color } = req.validatedBody;

    const category = await CategoriesModel.upsert({ id, name, color });
    res.status(201).json({ success: true, data: category });
  } catch (err) {
    if (err.code === '23505' && /name/i.test(err.constraint || '')) {
      return res.status(409).json({ success: false, error: 'Cette catégorie existe déjà' });
    }
    next(err);
  }
});

router.put('/:id', validate(categorySchema), async (req, res, next) => {
  try {
    const category = await CategoriesModel.update(parseInt(req.params.id, 10), req.validatedBody);
    if (!category) {
      return res.status(404).json({ success: false, error: 'Catégorie non trouvée' });
    }
    res.json({ success: true, data: category });
  } catch (err) {
    if (err.code === '23505' && /name/i.test(err.constraint || '')) {
      return res.status(409).json({ success: false, error: 'Cette catégorie existe déjà' });
    }
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const deleted = await CategoriesModel.delete(parseInt(req.params.id, 10));
    if (!deleted) {
      return res.status(404).json({ success: false, error: 'Catégorie non trouvée' });
    }
    res.json({ success: true, message: 'Catégorie supprimée' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
