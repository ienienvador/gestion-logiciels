# Base Logiciels

Application web de gestion d'une base de connaissances logicielle : fiches logiciels (nom, description, lien de téléchargement, image, version, catégorie) avec recherche et filtrage par catégories.

Outil interne **sans authentification** : il sert uniquement à centraliser et partager des liens de téléchargement.

## Fonctionnalités

- **Fiches logiciels** : nom, description, lien de téléchargement, image (avec aperçu), version, catégorie(s) — ajout, édition, suppression.
- **Image de logo optionnelle** : soit une URL, soit une image importée (capture d'écran, max 5 Mo, stockée avec la fiche) ; à défaut, l'icône de l'application s'affiche.
- **Multi-catégories** : une fiche peut appartenir à plusieurs catégories (cases à cocher dans le formulaire) ; le filtre par catégorie les retrouve toutes.
- **Recherche instantanée** sur le nom, la description et la version.
- **Filtrage par catégories** (compteur par catégorie, bouton « Tous »).
- **Gestion des catégories** : création, édition, suppression avec couleur.
- **Export / Import JSON** : sauvegarde réimportable (`Exporter` / `Importer`).
- **Thème sombre / clair** : bouton « 🌙 Thème » dans le menu ; le choix est mémorisé dans le navigateur.

## Architecture

```
┌─────────────┐     HTTP/REST      ┌─────────────┐     SQL      ┌─────────────┐
│  Frontend   │ ◄────────────────► │  Backend    │ ◄───────────► │  PostgreSQL │
│ HTML/JS/CSS │     JSON API       │ Node/Express│               │   (Docker)  │
└─────────────┘                    └─────────────┘               └─────────────┘
```

| Couche | Technologie | Emplacement |
|---|---|---|
| Frontend | HTML / CSS / JS vanilla | `index.html`, `styles.css`, `script.js` |
| Backend | Node.js + Express | `backend/` |
| Base de données | PostgreSQL 16 | conteneur Docker |

Le backend sert le frontend en statique **et** l'API : une seule adresse suffit.

## Démarrage rapide (Windows, dev local)

> **Le plus simple :** double-cliquez sur **`lancer.bat`** à la racine du projet.
> Il vérifie Docker, démarre la base si besoin, attend que PostgreSQL réponde,
> lance le serveur et ouvre **http://localhost:4789** dans le navigateur.
> La fenêtre doit rester ouverte (la fermer arrête le serveur).

Prérequis : [Node.js](https://nodejs.org) 20+ et [Docker Desktop](https://www.docker.com/products/docker-desktop/).

Manuellement :

```powershell
# 1. Démarrer Docker Desktop (s'il ne tourne pas)
Start-Process "$env:LOCALAPPDATA\Programs\DockerDesktop\Docker Desktop.exe"

# 2. Démarrer la base de données (créée une seule fois)
docker start gestion-logiciels-db
#   ...ou à la première fois :
#   docker run -d --name gestion-logiciels-db -e POSTGRES_USER=postgres `
#     -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=gestion_logiciels `
#     -p 5432:5432 postgres:16-alpine

# 3. Démarrer le backend (redémarrage auto via nodemon)
cd backend
npm install        # première fois seulement
npm run dev
```

Puis ouvrir **http://localhost:4789** dans le navigateur.

### Variables d'environnement

Aucun fichier de configuration n'est nécessaire : les valeurs par défaut sont intégrées au code (usage personnel). Elles restent modifiables si besoin :

| Variable | Défaut | Description |
|---|---|---|
| `PORT` | `4789` | Port du serveur (frontend + API) |
| `DB_HOST` | `localhost` | Hôte PostgreSQL (`db` dans le compose) |
| `DB_PORT` | `5432` | Port PostgreSQL |
| `DB_USER` / `DB_PASSWORD` | `postgres` | Identifiants PostgreSQL (par défaut) |
| `DB_NAME` | `gestion_logiciels` | Nom de la base |
| `CORS_ORIGIN` | *(origines locales)* | Liste d'origines autorisées, séparées par des virgules |
| `NODE_ENV` | `development` | `production` désactive les logs SQL et la stack d'erreurs |

Les tables (`categories`, `fiches`) sont créées automatiquement au démarrage du serveur.

## API REST

Format de réponse standard : `{ "success": true, "data": [...], "meta": {...} }`.

| Méthode | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | État du serveur |
| `GET` | `/api/categories` | Liste des catégories |
| `POST` | `/api/categories` | Crée une catégorie (`name`, `color` hex, `id` optionnel pour upsert) |
| `PUT` | `/api/categories/:id` | Met à jour une catégorie |
| `DELETE` | `/api/categories/:id` | Supprime (les fiches associées perdent leur catégorie) |
| `GET` | `/api/fiches` | Liste paginée — query : `search`, `categoryId`, `page`, `limit` (max 200) |
| `GET` | `/api/fiches/:id` | Détail d'une fiche |
| `POST` | `/api/fiches` | Crée une fiche (`id` optionnel pour upsert) |
| `PUT` | `/api/fiches/:id` | Met à jour une fiche |
| `DELETE` | `/api/fiches/:id` | Supprime une fiche |

Champs d'une fiche : `name`, `description`, `download_link` (URL), `image_url` (URL), `version`, `category_id`.

Validation des entrées avec Zod (schémas dans `backend/src/middleware/validate.js`). Limitation de débit : 300 requêtes / 15 min sur `/api`.

## Migration des données locales

Deux voies pour importer un export JSON (`fiches_logiciels_YYYY-MM-DD.json`) :

1. **Depuis l'UI** : bouton « 📤 Importer » — fusionne ou remplace les données existantes.
2. **Via le script** : placer le JSON dans `backend/data/`, puis :
   ```powershell
   npm run migrate
   ```
   Le script importe catégories et fiches dans une transaction, et réaligne les séquences PostgreSQL (`setval`) pour éviter toute collision de clés.

---

## Où sont stockées les données ?

Les données vivent **exclusivement dans PostgreSQL**, jamais dans le code :

| Contexte | Emplacement réel |
|---|---|
| Dev local (conteneur `gestion-logiciels-db`) | Volume Docker géré par Docker Desktop (WSL2 sur Windows) |
| `docker compose up` (conteneur `gestion_logiciels_db`) | Volume nommé `pgdata` (projet : `gestion-logiciels_pgdata`) |
| NAS / ZimaOS | Dossier `/DATA/AppData/gestion-logiciels/pgdata` (monté dans le conteneur `db`) |

> ⚠️ `docker compose down -v` **supprime le volume et donc toutes les fiches**. Un simple `down` conserve les données.

### Sauvegarde

```powershell
# Export SQL complet (à exécuter sur la machine qui héberge la base)
docker exec gestion_logiciels_db pg_dump -U postgres gestion_logiciels > sauvegarde.sql
```

Alternative depuis l'interface : bouton « 📤 Exporter » (export JSON réimportable via `npm run migrate`).

---

## Déploiement

> 📌 **Un seul fichier compose pour tous les environnements** (PC, NAS, ZimaOS, VPS) : **`docker-compose.yml`**. Aucune variable à configurer, aucun mot de passe à gérer : tout fonctionne par défaut (usage personnel).

L'image Docker (**`backend/Dockerfile`**, à construire depuis la **racine** du projet) contient le backend **et** le frontend. Elle utilise un utilisateur non-root et un healthcheck intégré ; `.dockerignore` exclut `node_modules` et `backend/data`.

### Option 1 — Docker Compose tout-en-un (recommandé)

Un seul fichier, une seule commande : la base PostgreSQL et l'application démarrent ensemble (la base est attendue via healthcheck avant le lancement de l'app).

```powershell
docker compose up -d --build
```

Puis ouvrir **http://localhost:4789**. Les données sont persistées dans le volume `pgdata`.

- Mise à jour : `docker compose up -d --build`
- Logs : `docker compose logs -f app`
- Arrêt : `docker compose down` (données conservées) — `docker compose down -v` pour tout supprimer

> ℹ️ Le compose n'expose pas le port 5432 de PostgreSQL sur l'hôte : la base n'est joignable que par le conteneur `app` (réseau interne Docker). Il peut donc coexister avec le conteneur de dev `gestion-logiciels-db` sans conflit de port.

### Option 2 — NAS / ZimaOS / serveur Linux

L'image est publiée sur Docker Hub : **`ienienvador/gestionlg:latest`** (et un tag par version, ex. `:1.3.1`). Inutile de copier un fichier `.tar` entre le PC et le NAS.

Installation sur ZimaOS (procédure validée) :

1. Sur le NAS, préparer le dossier de données : `/DATA/AppData/gestion-logiciels/pgdata`.
2. Dans l'interface ZimaOS : **Boutique d'applications → Mes applications → Installer une application personnalisée**, onglet **YAML**, puis coller un compose contenant :
   - un service `db` (`postgres:16-alpine`) avec le volume `/DATA/AppData/gestion-logiciels/pgdata:/var/lib/postgresql/data` et un healthcheck ;
   - un service `app` (`ienienvador/gestionlg:latest`, port `4789`, `DB_HOST=db`) ;
   - une section `x-casaos` (titre, `icon`, `port_map`) pour que ZimaOS affiche la fiche correctement.
3. **Réseau** : ZimaOS place les deux conteneurs sur le réseau `bridge` par défaut, où le nom `db` ne résout pas. Créer un réseau partagé et reconnecter la base avec l'alias `db` :
   ```bash
   sudo DOCKER_CONFIG=/tmp/.docker docker network create gl_net
   sudo DOCKER_CONFIG=/tmp/.docker docker network connect --alias db gl_net gestion_logiciels_db
   sudo DOCKER_CONFIG=/tmp/.docker docker network connect gl_net gl_app
   sudo DOCKER_CONFIG=/tmp/.docker docker restart gl_app
   ```
4. **Accéder** à l'application : `http://IP_DU_ZIMAOS:4789`

> 💡 Sur ZimaOS, le préfixe `sudo DOCKER_CONFIG=/tmp/.docker` évite l'erreur « mkdir /root/.docker: read-only file system ».
> 💡 Pour builder localement au lieu de télécharger (poste de dev) : `docker compose up -d --build`.

### Mises à jour automatiques (Watchtower)

Un conteneur `gl-watchtower` vérifie Docker Hub **toutes les 24 h** et met `gl_app` à jour tout seul :

```bash
sudo DOCKER_CONFIG=/tmp/.docker docker run -d --name gl-watchtower --restart unless-stopped \
  -v /var/run/docker.sock:/var/run/docker.sock containrrr/watchtower:latest gl_app --interval 86400
```

Seul le tag `latest` est surveillé : toujours pousser `latest` en plus du tag de version.

### Publier une nouvelle version

Depuis la racine du projet (PC) :

```powershell
docker build -t ienienvador/gestionlg:<version> -t ienienvador/gestionlg:latest -f backend/Dockerfile .
docker push ienienvador/gestionlg:<version>
docker push ienienvador/gestionlg:latest
git tag v<version> ; git push origin main --tags
# puis créer la release GitHub (gh release create v<version> ...)
```

Le NAS détecte la nouvelle image sous 24 h et redémarre `gl_app` (≈ 10 s d'indisponibilité).

### Mise à jour / maintenance (tous environnements Docker)

```bash
docker compose up -d --build   # rebuild + redémarrage (dev)
docker compose logs -f app     # suivre les logs
docker compose down            # arrêter (données conservées)
```

---

## Structure du projet

```
gestion-logiciels/
├── index.html                # Interface
├── styles.css
├── script.js                 # DataService (appels API) + SoftwareManager (UI)
├── lancer.bat                # Lancement en un double-clic (Windows)
├── docker-compose.yml        # Tout-en-un (build + base) — PC, NAS, ZimaOS, VPS
└── backend/
    ├── Dockerfile            # Image de production (build depuis la racine)
    ├── .dockerignore
    ├── package.json
    ├── scripts/migrate.js    # Import JSON → PostgreSQL
    └── src/
        ├── server.js         # Entry point + init DB + arrêt propre
        ├── app.js            # Express : static, CORS, helmet, rate-limit, routes
        ├── config/db.js      # Pool PostgreSQL + syncSequence
        ├── models/           # fiches.model.js, categories.model.js
        ├── routes/           # fiches.routes.js, categories.routes.js
        └── middleware/       # validate.js (Zod), errorHandler.js
```

## Notes techniques

- **Frontend** : `DataService` encapsule tous les appels API (chemins relatifs `/api/...`) ; `getAllFiches` parcourt les pages de l'API (200/page) jusqu'à épuisement de `meta.total`. Les données localStorage héritées sont migrées automatiquement vers l'API au premier lancement.
- **Sécurité** : helmet (hors CSP, à cause des styles inline), CORS restreint, rate-limiting, requêtes SQL paramétrées. Pas d'authentification (outil interne assumé).
- **Arrêt propre** : SIGTERM/SIGINT ferment le serveur HTTP puis le pool de connexions.

## Améliorations possibles

- Recherche full-text PostgreSQL (`tsvector`) si le volume dépasse ~10 000 fiches
- Pagination réelle côté UI (boutons précédent/suivant) au lieu du chargement complet
- `npm audit` périodique (vulnérabilités mineures dans les dépendances de dev)

## Versions

| Étiquette | Contenu |
|---|---|
| `v1.0.0` | Version initiale : fiches, catégories, recherche, import/export, API REST + PostgreSQL |
| `v1.0.1` | Correction : une fiche enregistrée apparaît immédiatement sans rafraîchissement |
| `v1.1.0` | Sélecteur de thème sombre / clair mémorisé dans le navigateur |
| `v1.1.1` | Correction : le clic sur une catégorie filtre bien les fiches ; bouton « Tous » persistent |
| `v1.1.2` | Ajout des icônes de l'application (SVG + PNG) |
| `v1.2.0` | Simplification : un seul compose pour tous les environnements ; suppression des `.env` et des variables de mot de passe (usage personnel) |
| `v1.2.1` | Correction : suppression définitive de `dotenv` du code (plus besoin des `.env`) — l'application démarre correctement dans Docker |
| `v1.3.0` | Icône de l'application servie par le conteneur (affichage ZimaOS) ; image publiée sur Docker Hub (`ienienvador/gestionlg`) |
| `v1.3.1` | Icône de l'application dans l'en-tête de la sidebar et comme favicon d'onglet |
| `v1.4.0` | Image de logo optionnelle ; import d'image / capture d'écran (stockée avec la fiche) ; multi-catégories par fiche (cases à cocher) |