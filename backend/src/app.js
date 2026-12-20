const express = require('express');
const path = require('path');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const { errorHandler, notFound } = require('./middleware/errorHandler');
const categoriesRoutes = require('./routes/categories.routes');
const fichesRoutes = require('./routes/fiches.routes');

const app = express();

// CSP désactivée : le frontend utilise des styles inline et le projet
// n'a pas de build step pour générer des nonces. Le reste de helmet s'applique.
app.use(helmet({ contentSecurityPolicy: false }));

const frontendPath = path.join(__dirname, '..', '..');
app.use(express.static(frontendPath));

// Origines autorisées : CORS_ORIGIN (liste séparée par des virgules) ou
// par défaut les origines locales de développement.
const defaultOrigins = ['http://localhost:4789', 'http://127.0.0.1:4789', 'http://localhost:5500', 'http://127.0.0.1:5500'];
const corsOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean)
  : defaultOrigins;

app.use(cors({
  origin: corsOrigins,
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type'],
}));

// Limitation du débit sur l'API (protection contre le brute-force / flood)
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Trop de requêtes, réessayez plus tard' },
});
app.use('/api', apiLimiter);

// Limite relevée à 8 Mo : les captures d'écran importées depuis le
// formulaire sont envoyées en data-URL base64 (JSON).
app.use(express.json({ limit: '8mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ success: true, message: 'API opérationnelle', timestamp: new Date().toISOString() });
});

app.use('/api/categories', categoriesRoutes);
app.use('/api/fiches', fichesRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
