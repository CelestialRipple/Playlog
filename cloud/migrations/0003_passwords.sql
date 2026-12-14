-- Apply once after 0002_members.sql. Existing accounts keep their email login.
ALTER TABLE members ADD COLUMN password_hash TEXT;
