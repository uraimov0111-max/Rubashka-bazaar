CREATE TABLE refresh_token_history (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 session_id uuid NOT NULL REFERENCES user_sessions(id),
 digest text NOT NULL UNIQUE,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX refresh_history_session ON refresh_token_history(session_id);
CREATE TRIGGER touch BEFORE UPDATE ON refresh_token_history FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
