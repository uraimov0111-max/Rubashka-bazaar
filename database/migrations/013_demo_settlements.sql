CREATE TABLE demo_settlements (
  group_id uuid PRIMARY KEY REFERENCES order_store_groups(id) ON DELETE CASCADE,
  actor_id uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
