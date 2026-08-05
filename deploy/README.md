# SMART-CRM backend — Google Cloud deploy

Project: `smart-crm-504513` (SMART-CRM)  
Region: `asia-south1`  
Service: `smart-crm-api` (Cloud Run)  
Image: `asia-south1-docker.pkg.dev/smart-crm-504513/smart-crm/backend`

## What auto-deploys

On every push to `main` (after the GitHub trigger is connected):

1. Cloud Build reads `cloudbuild.yaml`
2. Builds `backend/Dockerfile`
3. Pushes to Artifact Registry
4. Deploys Cloud Run service `smart-crm-api`

## Files

| File | Purpose |
|------|---------|
| `backend/Dockerfile` | Production container |
| `backend/.dockerignore` | Slim Docker context |
| `cloudbuild.yaml` | Build + deploy pipeline |
| `.gcloudignore` | Slim Cloud Build upload |
| `deploy/setup-gcp-backend.ps1` | One-time setup helper |

## Connect GitHub auto-deploy (one time)

1. Open [Cloud Build Triggers](https://console.cloud.google.com/cloud-build/triggers?project=smart-crm-504513)
2. **Connect repository** → GitHub → `Fedhub-Software-Solution/crm-project`
3. Create trigger:
   - Name: `smart-crm-backend`
   - Event: Push to a branch
   - Branch: `^main$`
   - Config: `cloudbuild.yaml` (repository root)
   - Included files (optional): two separate patterns — `backend/**` and `cloudbuild.yaml`  
     (do **not** enter them as one comma-separated value; that blocks all builds)

Or after the GitHub connection exists:

```bash
gcloud builds triggers create github \
  --name=smart-crm-backend \
  --repo-name=crm-project \
  --repo-owner=Fedhub-Software-Solution \
  --branch-pattern="^main$" \
  --build-config=cloudbuild.yaml \
  --include-logs-with-status \
  --project=smart-crm-504513
```

## Manual deploy

```bash
gcloud config set project smart-crm-504513
gcloud builds submit --config=cloudbuild.yaml .
```

## Database / env

Config is centralized in `backend/src/shared/config/env.ts`:

| Environment | How config is loaded |
|-------------|----------------------|
| **Local** (`npm run dev`) | `backend/.env` (overrides leftover shell `PG*` vars) |
| **Cloud Run** | Service / trigger env vars (`NODE_ENV=production`) |

**Local** — copy `backend/.env.example` → `backend/.env` (localhost Postgres, `PGSSLMODE=disable`).

**Production** — set on Cloud Run / Cloud Build trigger:

- `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE`
- `PGSSLMODE=require` (also auto-enabled for non-localhost hosts)
- `PGPOOL_MAX=3`
- `CLIENT_ORIGIN=https://smartcrm.fedhubsoftware.com` (comma-separated for multiple)
- `JWT_SECRET` (strong secret)

Frontend:

- Local: no `VITE_API_URL` → Vite proxies `/api` to `:5000`
- Production build: `frontend/.env.production` → Cloud Run `/api` URL

Do not commit real DB passwords. Set `_PGPASSWORD` / `_JWT_SECRET` on the Cloud Build trigger.
## Health check

```bash
curl https://SERVICE_URL/health
```
