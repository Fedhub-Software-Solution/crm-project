# One-time SMART-CRM backend deploy setup (Cloud Run + Cloud Build + GitHub)
# Run from repo root in PowerShell:
#   .\deploy\setup-gcp-backend.ps1

$ErrorActionPreference = "Stop"
$PROJECT = "smart-crm-504513"
$REGION = "asia-south1"
$REPO = "smart-crm"
$SERVICE = "smart-crm-api"
$GITHUB_OWNER = "Fedhub-Software-Solution"
$GITHUB_REPO = "crm-project"

Write-Host "==> Using project $PROJECT"
gcloud config set project $PROJECT | Out-Null

Write-Host "==> Enabling APIs"
gcloud services enable `
  run.googleapis.com `
  cloudbuild.googleapis.com `
  artifactregistry.googleapis.com `
  secretmanager.googleapis.com `
  iam.googleapis.com

Write-Host "==> Ensuring Artifact Registry repo"
$repoExists = gcloud artifacts repositories describe $REPO --location=$REGION 2>$null
if (-not $?) {
  gcloud artifacts repositories create $REPO `
    --repository-format=docker `
    --location=$REGION `
    --description="SMART-CRM container images"
}

$projectNumber = gcloud projects describe $PROJECT --format="value(projectNumber)"
$cbSa = "${projectNumber}@cloudbuild.gserviceaccount.com"
$runSa = "${projectNumber}-compute@developer.gserviceaccount.com"

Write-Host "==> Granting Cloud Build deploy permissions"
gcloud projects add-iam-policy-binding $PROJECT --member="serviceAccount:$cbSa" --role="roles/run.admin" --quiet | Out-Null
gcloud projects add-iam-policy-binding $PROJECT --member="serviceAccount:$cbSa" --role="roles/iam.serviceAccountUser" --quiet | Out-Null
gcloud projects add-iam-policy-binding $PROJECT --member="serviceAccount:$cbSa" --role="roles/artifactregistry.writer" --quiet | Out-Null

Write-Host "==> Submitting first Cloud Build (manual)"
gcloud builds submit --config=cloudbuild.yaml .

Write-Host ""
Write-Host "==> Service URL:"
gcloud run services describe $SERVICE --region=$REGION --format="value(status.url)"

Write-Host ""
Write-Host "GitHub auto-deploy:"
Write-Host "1. Open https://console.cloud.google.com/cloud-build/triggers?project=$PROJECT"
Write-Host "2. Connect repository: $GITHUB_OWNER/$GITHUB_REPO"
Write-Host "3. Create trigger:"
Write-Host "   - Event: Push to a branch"
Write-Host "   - Branch: ^main$"
Write-Host "   - Configuration: cloudbuild.yaml (repo root)"
Write-Host "   - Included files filter (optional): backend/**,cloudbuild.yaml"
Write-Host ""
Write-Host "Or after GitHub is connected, run:"
Write-Host "  gcloud builds triggers create github --name=smart-crm-backend --repo-name=$GITHUB_REPO --repo-owner=$GITHUB_OWNER --branch-pattern='^main$' --build-config=cloudbuild.yaml --include-logs-with-status"
