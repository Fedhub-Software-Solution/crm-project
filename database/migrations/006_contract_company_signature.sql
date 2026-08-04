-- Store company signature image (base64 data URL)
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS company_signature_url TEXT;
