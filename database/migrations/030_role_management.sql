-- Role management: normalize roles + active flag

UPDATE users SET role = LOWER(TRIM(role));
UPDATE users SET role = 'employee' WHERE role IS NULL OR role NOT IN ('admin', 'manager', 'employee');

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_role_check'
  ) THEN
    ALTER TABLE users
      ADD CONSTRAINT users_role_check
      CHECK (role IN ('admin', 'manager', 'employee'));
  END IF;
END $$;
