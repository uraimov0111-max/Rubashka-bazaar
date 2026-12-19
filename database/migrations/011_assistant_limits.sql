CREATE TABLE assistant_usage (
  user_id uuid NOT NULL REFERENCES users,
  usage_day date NOT NULL,
  attempts integer NOT NULL CHECK (attempts BETWEEN 1 AND 10),
  PRIMARY KEY (user_id,usage_day)
);
