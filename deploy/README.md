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

Cloud Run currently uses substitution env vars in `cloudbuild.yaml`
(`PGHOST`, `PGUSER`, `PGPASSWORD`, `PGDATABASE`, `JWT_SECRET`, `CLIENT_ORIGIN`).

Point `_PGHOST` / credentials at Cloud SQL (or a public Postgres host) and set a strong `_JWT_SECRET` on the trigger or via:

```bash
gcloud run services update smart-crm-api \
  --region=asia-south1 \
  --set-env-vars=PGHOST=...,PGUSER=...,PGPASSWORD=...,PGDATABASE=fhs_crm,JWT_SECRET=...,CLIENT_ORIGIN=https://your-frontend
```

For Cloud SQL, also attach the instance:

```bash
gcloud run services update smart-crm-api \
  --region=asia-south1 \
  --add-cloudsql-instances=PROJECT:REGION:INSTANCE
```

## Health check

```bash
curl https://SERVICE_URL/health
```
