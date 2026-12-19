# Build depuis la racine du projet : docker build -f backend/Dockerfile .
# Layout miroir du dev local : /app/backend/src + frontend à la racine /app
# (app.js résout le frontend via __dirname/../.. — voir backend/src/app.js)
FROM node:20-alpine

WORKDIR /app

# Dépendances de production d'abord (cache de layers)
COPY backend/package*.json ./backend/
RUN cd backend && npm ci --omit=dev && npm cache clean --force

# Backend puis frontend (servi en statique par Express)
COPY backend/ ./backend/
COPY index.html styles.css script.js icon.svg icon.png ./

# Utilisateur non-root
USER node

EXPOSE 4789

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://localhost:4789/api/health || exit 1

CMD ["node", "backend/src/server.js"]