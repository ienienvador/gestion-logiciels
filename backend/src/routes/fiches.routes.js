const { Router } = require('express');
const FichesModel = require('../models/fiches.model');
const { validate, ficheCreateSchema, ficheUpdateSchema } = require('../middleware/validate');

const router = Router();

const MAX_LIMIT = 200;

router.get('/', async (req, res, next) => {
  try {
    const { search, categoryId, page, limit } = req.query;

    let parsedPage = parseInt(page, 10);
    if (!Number.isFinite(parsedPage) || parsedPage < 1) parsedPage = 1;

    let parsedLimit = parseInt(limit, 10);
    if (!Number.isFinite(parsedLimit) || parsedLimit < 1) parsedLimit = 50;
    parsedLimit = Math.min(parsedLimit, MAX_LIMIT);

    let parsedCategoryId = parseInt(categoryId, 10);
    if (!Number.isFinite(parsedCategoryId) || parsedCategoryId < 1) parsedCategoryId = undefined;

    const result = await FichesModel.findAll({
      search,
      categoryId: parsedCategoryId,
      page: parsedPage,
      limit: parsedLimit,
    });
    res.json({
      success: true,
      data: result.rows,
      meta: { total: result.total, page: result.page, limit: result.limit },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const fiche = await FichesModel.findById(parseInt(req.params.id, 10));
    if (!fiche) {
      return res.status(404).json({ success: false, error: 'Fiche non trouvée' });
    }
    res.json({ success: true, data: fiche });
  } catch (err) {
    next(err);
  }
});

router.post('/', validate(ficheCreateSchema), async (req, res, next) => {
  try {
    const { id, name, description, download_link, image_url, version, category_id, category_ids } = req.validatedBody;

    // Compatibilité : si category_ids n'est pas fourni, on part de category_id
    let catIds = category_ids;
    if (!Array.isArray(catIds)) {
      catIds = category_id ? [category_id] : [];
    }

    const fiche = await FichesModel.upsert({
      id,
      name,
      description,
      download_link,
      image_url,
      version,
      category_ids: catIds,
    });
    res.status(201).json({ success: true, data: fiche });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', validate(ficheUpdateSchema), async (req, res, next) => {
  try {
    const fiche = await FichesModel.update(parseInt(req.params.id, 10), req.validatedBody);
    if (!fiche) {
      return res.status(404).json({ success: false, error: 'Fiche non trouvée' });
    }
    res.json({ success: true, data: fiche });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const deleted = await FichesModel.delete(parseInt(req.params.id, 10));
    if (!deleted) {
      return res.status(404).json({ success: false, error: 'Fiche non trouvée' });
    }
    res.json({ success: true, message: 'Fiche supprimée' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
