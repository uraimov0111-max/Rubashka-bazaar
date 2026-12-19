ALTER TABLE user_sessions ADD COLUMN is_demo boolean NOT NULL DEFAULT false;
CREATE TABLE demo_credentials (
  login text PRIMARY KEY CHECK(login ~ '^[a-z0-9._-]{3,64}$'),
  user_id uuid NOT NULL UNIQUE REFERENCES users,
  password_salt text NOT NULL CHECK(password_salt ~ '^[a-f0-9]{32}$'),
  password_hash text NOT NULL CHECK(password_hash ~ '^[a-f0-9]{128}$'),
  created_at timestamptz NOT NULL DEFAULT now()
);
