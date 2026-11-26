ALTER TABLE users ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE users SET is_demo = TRUE
WHERE email REGEXP '^(campus[.]demo[.]|demo)[0-9]{3}@commonground[.]example$';
