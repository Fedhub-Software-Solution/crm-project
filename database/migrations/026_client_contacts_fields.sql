-- Expand client_contacts to match Worksuite Add Contact fields
ALTER TABLE client_contacts
  ADD COLUMN IF NOT EXISTS salutation VARCHAR(50),
  ADD COLUMN IF NOT EXISTS password_hash TEXT,
  ADD COLUMN IF NOT EXISTS country VARCHAR(100),
  ADD COLUMN IF NOT EXISTS mobile VARCHAR(50),
  ADD COLUMN IF NOT EXISTS mobile_country_code VARCHAR(20),
  ADD COLUMN IF NOT EXISTS address TEXT,
  ADD COLUMN IF NOT EXISTS gender VARCHAR(30),
  ADD COLUMN IF NOT EXISTS language VARCHAR(50) DEFAULT 'English',
  ADD COLUMN IF NOT EXISTS login_allowed BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS avatar_url TEXT;

UPDATE client_contacts
SET mobile = phone
WHERE (mobile IS NULL OR mobile = '') AND phone IS NOT NULL AND phone <> '';
