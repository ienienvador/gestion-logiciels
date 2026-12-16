const { z } = require('zod');

// Accepte un id numérique ou une chaîne numérique (données locales migrées)
const idSchema = z.union([
  z.number().int().positive(),
  z.string().regex(/^\d+$/).transform(Number),
]);

const categoryIdSchema = z.union([idSchema, z.null()]).optional();

const categorySchema = z.object({
  name: z.string().min(1, 'Le nom est requis').max(100),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Couleur invalide (format hexadécimal requis)'),
});

const categoryCreateSchema = categorySchema.extend({
  id: idSchema.optional(),
});

const ficheSchema = z.object({
  name: z.string().min(1, 'Le nom est requis').max(255),
  description: z.string().min(1, 'La description est requise'),
  download_link: z.string().url('Lien de téléchargement invalide'),
  image_url: z.string().url("URL de l'image invalide"),
  version: z.string().max(50).optional().default(''),
  category_id: categoryIdSchema,
});

const ficheCreateSchema = ficheSchema.extend({
  id: idSchema.optional(),
});

const ficheUpdateSchema = ficheSchema.partial();

function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const errors = result.error.errors.map(e => ({
        field: e.path.join('.'),
        message: e.message,
      }));
      return res.status(400).json({ success: false, errors });
    }
    req.validatedBody = result.data;
    next();
  };
}

module.exports = { validate, categorySchema, categoryCreateSchema, ficheSchema, ficheCreateSchema, ficheUpdateSchema };
