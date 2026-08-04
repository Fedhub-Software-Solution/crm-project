# FedHub CRM

A full-stack CRM for FedHub Software.

- **Frontend** — React + Vite + Redux Toolkit (RTK Query) → [`frontend/`](./frontend)
- **Backend** — Node.js + Express → [`backend/`](./backend)
- **Database** — PostgreSQL schema + seed data → [`database/`](./database)

## Features

- Dark sidebar navigation (Dashboard, Leads → Lead Contact / Deals, Clients, Events, Notice Board, Messages)
- Dashboard with stat cards and a "Deals by Stage" chart
- **Lead Contacts** — list + Add/Edit slide-over (with optional "Create Deal" section)
- **Deals** — list with pipeline stages + Add/Edit slide-over
- **Clients** — list with status badges + Add/Edit slide-over
- Sticky notes, search, filters, and three-dot row actions throughout
- Login / logout with JWT authentication

## Project structure

```
CRM/
├── backend/                 Express API (TypeScript, feature-based)
│   └── src/
│       ├── app/             server.ts + routes composer
│       ├── features/        auth, clients, leads, deals, dashboard, sticky-notes, lookups
│       │   └── <feature>/   *.controller.ts + *.routes.ts
│       ├── shared/          config/db, middleware/auth, utils, types
│       └── scripts/initDb.ts
├── frontend/                React + Vite + RTK Query (TypeScript, feature-based)
│   └── src/
│       ├── app/             App.tsx (routes) + store.ts
│       ├── features/        auth, dashboard, leads, deals, clients, sticky-notes
│       ├── shared/          api, components, styles, types
│       └── main.tsx
└── database/                schema.sql + seed.sql
```

## Getting started

### 1. Database

Create the database, then load schema + seed:

```bash
createdb fhs_crm
psql -U postgres -d fhs_crm -f database/schema.sql
psql -U postgres -d fhs_crm -f database/seed.sql
```

### 2. Backend

```bash
cd backend
cp .env.example .env      # edit DB credentials
npm install
npm run db:init           # optional: applies schema.sql + seed.sql via Node
npm run dev               # http://localhost:5000
```

### 3. Frontend

```bash
cd frontend
npm install
npm run dev               # http://localhost:5173  (proxies /api → :5000)
```

## API endpoints

| Method | Path                     | Description            |
|--------|--------------------------|------------------------|
| GET    | `/api/dashboard/stats`   | Totals + deals by stage|
| GET/POST | `/api/clients`         | List / create clients  |
| GET/PUT/DELETE | `/api/clients/:id`| Read / update / delete |
| GET/POST | `/api/leads`           | List / create leads    |
| GET/PUT/DELETE | `/api/leads/:id`  | Read / update / delete |
| GET/POST | `/api/deals`           | List / create deals    |
| GET/PUT/DELETE | `/api/deals/:id`  | Read / update / delete |
| PATCH  | `/api/deals/:id/stage`   | Move deal to a stage   |
| GET    | `/api/users` `/api/lead-sources` `/api/pipelines` `/api/stages` | Lookups |
