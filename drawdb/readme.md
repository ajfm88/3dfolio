<div align="center">
    <img width="64" alt="drawDB logo" src="./src/assets/icon_dark_64.png">
    <h1>drawDB</h1>
</div>

<h3 align="center">Free, simple, and intuitive database schema editor and SQL generator.</h3>

<div align="center" style="margin-bottom:12px;">
    <a href="https://ajfm88.com/drawdb"><img src="https://img.shields.io/badge/Live%20Demo-Vercel-000000?style=for-the-badge&logo=vercel"/></a>
</div>

<h3 align="center"><img width="700" style="border-radius:5px;" alt="drawDB screenshot demo" src="drawdb.png"></h3>

DrawDB is a robust and user-friendly database entity relationship diagram (ERD) editor right in your browser. Build diagrams with a few clicks, export and import SQL scripts, generate migrations, customize your editor, and more without creating an account.

## Project Structure

```
drawdb/
├── public/                          # Static files served by Vite
│   ├── config.js                    # Runtime configuration defaults
│   └── hero_ss.png                  # Editor gallery image
├── src/
│   ├── api/                         # API request helpers
│   ├── assets/                      # Database logos and editor images
│   ├── cloud/                       # Sign-in, cloud diagrams, versions, sharing and members
│   ├── components/
│   │   ├── CodeEditor/              # DBML editor and setup
│   │   ├── EditorCanvas/            # Tables, relationships, notes, views and areas
│   │   ├── EditorHeader/            # Editor actions, dialogs and side sheets
│   │   ├── EditorSidePanel/         # Diagram data panels and DBML view
│   │   ├── SortableList/            # Drag-and-drop lists
│   │   ├── FloatingControls.jsx     # Canvas zoom and fullscreen controls
│   │   ├── StartModal.jsx           # New diagram setup
│   │   ├── Thumbnail.jsx            # Diagram preview renderer
│   │   └── Workspace.jsx            # Main diagram editor composition
│   ├── config/                      # API and app configuration
│   ├── context/                     # Diagram state, selection, layout and history
│   ├── data/                        # Database definitions, types and seed data
│   ├── dbmlAssist/                  # DBML completion and code-to-canvas table sync
│   ├── hooks/                       # Hooks for editor state and actions
│   ├── i18n/                        # Localization setup and translations
│   ├── icons/                       # Custom editor icons
│   ├── pages/                       # Editor, templates gallery and fallback page
│   ├── templates/                   # Ready-made diagram data
│   ├── utils/                       # DBML, SQL, migrations, layout and export helpers
│   ├── App.jsx                      # Routes and app-level state provider
│   ├── index.css                    # Global app styles
│   └── main.jsx                     # React entry point and cloud wrapper
├── test/                            # Cloud, DBML and diagram behavior tests
├── drawdb.png                       # Screenshot shown in this readme
├── index.html                       # Vite app document
├── package.json                     # drawDB scripts and dependencies
├── package-lock.json
├── postcss.config.js
├── tailwind.config.js
├── vite.config.js                   # /dbdesign base path and build output
└── readme.md
```

## Getting Started

### Local Development

```bash
git clone https://github.com/ajfm88/3dfolio
cd 3dfolio/drawdb
npm install
npm run dev
```

### Build

```bash
git clone https://github.com/ajfm88/3dfolio
cd 3dfolio/drawdb
npm install
npm run build
```

### Docker Build

```bash
docker build -t drawdb .
docker run -p 3000:80 drawdb
```

If you want to enable sharing, set up the [server](https://github.com/drawdb-io/drawdb-server) and environment variables according to `.env.sample`. This is optional unless you need to share files.

With the Docker image, pass the server URL when starting the container. No rebuild is needed:

```bash
docker run -p 3000:80 -e VITE_BACKEND_URL=https://your-drawdb-server.example.com ghcr.io/drawdb-io/drawdb:latest
```
