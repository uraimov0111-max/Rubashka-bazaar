CREATE TABLE courier_accounts (
  courier_id uuid PRIMARY KEY REFERENCES couriers,
  user_id uuid NOT NULL UNIQUE REFERENCES users,
  linked_by uuid NOT NULL REFERENCES users,
  linked_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE courier_tracking_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  order_id uuid NOT NULL REFERENCES orders,
  event text NOT NULL CHECK(event IN ('EN_ROUTE','FAILED','HANDED_OVER')),
  reason text CHECK(reason IS NULL OR length(reason) BETWEEN 1 AND 500),
  actor_id uuid NOT NULL REFERENCES users,
  CHECK((event='FAILED')=(reason IS NOT NULL))
);
CREATE INDEX courier_tracking_order ON courier_tracking_events(order_id,created_at,id);
