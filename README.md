# Base Logiciels

Application web de gestion d'une base de connaissances logicielle : fiches logiciels (nom, description, lien de téléchargement, image, version, catégorie) avec recherche et filtrage par catégories.

Outil interne **sans authentification** : il sert uniquement à centraliser et partager des liens de téléchargement.

## Fonctionnalités

- **Fiches logiciels** : nom, description, lien de téléchargement, image (avec aperçu), version, catégorie — ajout, édition, suppression.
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

Copier `backend/.env.example` vers `backend/.env` et ajuster si besoin :

| Variable | Défaut | Description |
|---|---|---|
| `PORT` | `4789` | Port du serveur (frontend + API) |
| `DB_HOST` | `localhost` | Hôte PostgreSQL |
| `DB_PORT` | `5432` | Port PostgreSQL |
| `DB_USER` / `DB_PASSWORD` | `postgres` | Identifiants PostgreSQL |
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
| NAS / ZimaOS / VPS (`docker-compose.prod.yml`) | `PGDATA_PATH` du `.env` (défaut : volume `gl_pgdata`) |

> ⚠️ `docker compose down -v` **supprime le volume et donc toutes les fiches**. Un simple `down` conserve les données.

### Sauvegarde

```powershell
# Export SQL complet (à exécuter sur la machine qui héberge la base)
docker exec gestion_logiciels_db pg_dump -U postgres gestion_logiciels > sauvegarde.sql
```

Alternative depuis l'interface : bouton « 📤 Exporter » (export JSON réimportable via `npm run migrate`).

---

## Déploiement

> 📌 Ce README est la **seule référence** : les anciens fichiers dédiés (`README-ZIMAOS.md`, `docker-compose.zimaos.yml`, `docker-compose.nas.yml`, `PLAN_OPTION_B.md`) ont été consolidés ici. Un seul compose de production existe : **`docker-compose.prod.yml`**, qui couvre le NAS, ZimaOS et les VPS Linux.

L'image Docker (**`backend/Dockerfile`**, à construire depuis la **racine** du projet) contient le backend **et** le frontend. Elle utilise un utilisateur non-root et un healthcheck intégré ; `.dockerignore` exclut `node_modules`, `.env` et `backend/data`.

### Option 1 — Docker Compose tout-en-un (recommandé)

Un seul fichier, un seul commande : la base PostgreSQL et l'application démarrent ensemble (la base est attendue via healthcheck avant le lancement de l'app).

```powershell
docker compose up -d --build
```

Puis ouvrir **http://localhost:4789**. Les données sont persistées dans le volume `pgdata`.

- Mise à jour : `docker compose up -d --build`
- Logs : `docker compose logs -f app`
- Arrêt : `docker compose down` (données conservées) — `docker compose down -v` pour tout supprimer

> ℹ️ Le compose n'expose pas le port 5432 de PostgreSQL sur l'hôte : la base n'est joignable que par le conteneur `app` (réseau interne Docker). Il peut donc coexister avec le conteneur de dev `gestion-logiciels-db` sans conflit de port.

### Option 2 — Image seule (base déjà existante ailleurs)

```powershell
# Depuis la racine du projet
docker build -f backend/Dockerfile -t gestion-logiciels .

docker run -d --name gestion-logiciels -p 4789:4789 `
  -e DB_HOST=hote-de-la-base `
  -e DB_PASSWORD=motdepasse `
  gestion-logiciels
```

Adapter les variables `-e` selon l'environnement (`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`).

### Option 3 — NAS / ZimaOS / serveur Linux

Un compose dédié existe pour les déploiements sur NAS : **`docker-compose.prod.yml`**.

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

Il reprend le compose tout-en-un avec en plus :

- un mot de passe base configurable : `DB_PASSWORD`
- un port d'application configurable : `APP_PORT` (défaut 4789)
- un emplacement de données configurable : `PGDATA_PATH` (défaut : volume nommé `gl_pgdata`)

Ces variables se définissent dans un fichier **`.env`** placé à côté du compose, ou en préfixe de la commande.

#### Procédure ZimaOS (ZimaBoard / ZimaCube)

1. **Copier le projet** sur le NAS, par exemple via le gestionnaire de fichiers ou SMB, dans :
   `/DATA/AppData/gestion-logiciels/`
2. **Se connecter en SSH** au ZimaOS, puis créer le fichier de configuration :
   ```bash
   cd /DATA/AppData/gestion-logiciels
   cat > .env <<'EOF'
   DB_PASSWORD=un-mot-de-passe-solide
   PGDATA_PATH=/DATA/AppData/gestion-logiciels/postgres
   EOF
   ```
3. **Construire et lancer** :
   ```bash
   docker compose -f docker-compose.prod.yml up -d --build
   ```
4. **Accéder** à l'application : `http://IP_DU_ZIMAOS:4789`

Les données PostgreSQL sont stockées dans `/DATA/AppData/gestion-logiciels/postgres` (survit aux mises à jour de l'application et aux suppressions de conteneurs).

#### Procédure NAS générique / VPS Linux

Même principe, avec les chemins adaptés au NAS (Synology, QNAP, Unraid…) ou au serveur :

```bash
scp -r ./gestion-logiciels user@serveur:/opt/gestion-logiciels
ssh user@serveur
cd /opt/gestion-logiciels
echo "DB_PASSWORD=un-mot-de-passe-solide" > .env
docker compose -f docker-compose.prod.yml up -d --build
```

> 💡 Si le NAS ne permet pas de builder (peu de RAM/CPU), builder l'image sur un poste puis la transférer :
> ```powershell
> docker save gestion-logiciels:latest -o gestion-logiciels.tar
> # copier le .tar sur le NAS, puis :
> docker load -i gestion-logiciels.tar
> ```
> et lancer le compose sans `--build`.

#### Mise à jour / maintenance (tous environnements Docker)

```bash
docker compose -f docker-compose.prod.yml pull   # si image externe
docker compose -f docker-compose.prod.yml up -d --build   # rebuild + redémarrage
docker compose -f docker-compose.prod.yml logs -f app     # suivre les logs
docker compose -f docker-compose.prod.yml down            # arrêter (données conservées)
```

---

## Structure du projet

```
gestion-logiciels/
├── index.html                # Interface
├── styles.css
├── script.js                 # DataService (appels API) + SoftwareManager (UI)
├── lancer.bat                # Lancement en un double-clic (Windows)
├── docker-compose.yml        # Dev local tout-en-un (build + base)
├── docker-compose.prod.yml   # Déploiement NAS / ZimaOS / VPS
└── backend/
    ├── .env.example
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