CREATE TABLE couriers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  name text NOT NULL CHECK(length(name) BETWEEN 1 AND 100),
  phone text NOT NULL UNIQUE CHECK(phone ~ '^\+998[0-9]{9}$')
);

CREATE TABLE order_couriers (
  order_id uuid PRIMARY KEY REFERENCES orders,
  courier_id uuid NOT NULL REFERENCES couriers,
  assigned_by uuid NOT NULL REFERENCES users,
  assigned_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX order_courier_lookup ON order_couriers(courier_id);

CREATE TABLE courier_assignment_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  order_id uuid NOT NULL REFERENCES orders,
  courier_id uuid NOT NULL REFERENCES couriers,
  actor_id uuid NOT NULL REFERENCES users
);
CREATE INDEX courier_assignment_history_order ON courier_assignment_history(order_id,created_at,id);
