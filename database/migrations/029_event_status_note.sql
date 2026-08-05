-- Status note captured when marking an event Complete or Cancelled

ALTER TABLE events
  ADD COLUMN IF NOT EXISTS status_note TEXT;
