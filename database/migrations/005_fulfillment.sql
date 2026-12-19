-- Seller stock remains in inventory; only received goods can be sold from the hub.
CREATE TABLE warehouse_stock (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  store_id uuid NOT NULL,
  variant_id uuid NOT NULL UNIQUE,
  on_hand_qty integer NOT NULL DEFAULT 0 CHECK(on_hand_qty>=0),
  reserved_qty integer NOT NULL DEFAULT 0 CHECK(reserved_qty BETWEEN 0 AND on_hand_qty),
  available_qty integer GENERATED ALWAYS AS (on_hand_qty-reserved_qty) STORED,
  FOREIGN KEY(store_id,variant_id) REFERENCES product_variants(store_id,id)
);
CREATE TRIGGER touch BEFORE UPDATE ON warehouse_stock FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TABLE warehouse_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  stock_id uuid NOT NULL REFERENCES warehouse_stock,
  on_hand_delta integer NOT NULL,
  reserved_delta integer NOT NULL,
  reason text NOT NULL
);
CREATE FUNCTION record_warehouse_change() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE physical integer:=NEW.on_hand_qty; reserved integer:=NEW.reserved_qty;
BEGIN
 IF TG_OP='UPDATE' THEN
  physical:=physical-OLD.on_hand_qty; reserved:=reserved-OLD.reserved_qty;
 END IF;
 IF physical<>0 OR reserved<>0 THEN
  INSERT INTO warehouse_movements(stock_id,on_hand_delta,reserved_delta,reason)
  VALUES(NEW.id,physical,reserved,coalesce(nullif(current_setting('libos.movement_reason',true),''),TG_OP));
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER stock_history AFTER INSERT OR UPDATE ON warehouse_stock FOR EACH ROW EXECUTE FUNCTION record_warehouse_change();
CREATE TABLE delivery_quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  user_id uuid NOT NULL REFERENCES users,
  expires_at timestamptz NOT NULL DEFAULT now()+interval '5 minutes',
  snapshot jsonb NOT NULL
);
CREATE INDEX quote_user ON delivery_quotes(user_id,created_at DESC);
CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  user_id uuid NOT NULL REFERENCES users,
  quote_id uuid NOT NULL UNIQUE REFERENCES delivery_quotes,
  status text NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','PACKING','DELIVERING','COMPLETED','CANCELLED','EXPIRED')),
  payment_method text NOT NULL DEFAULT 'COD' CHECK(payment_method='COD'),
  payment_status text NOT NULL DEFAULT 'UNPAID' CHECK(payment_status IN ('UNPAID','COLLECTED')),
  recipient_name text NOT NULL,
  phone text NOT NULL CHECK(phone ~ '^\+[1-9][0-9]{7,14}$'),
  address_snapshot jsonb NOT NULL,
  delivery_snapshot jsonb NOT NULL,
  products_total bigint NOT NULL CHECK(products_total>=0),
  delivery_total bigint NOT NULL CHECK(delivery_total>=0),
  total bigint NOT NULL CHECK(total=products_total+delivery_total),
  expires_at timestamptz NOT NULL DEFAULT now()+interval '30 minutes',
  CHECK((status='COMPLETED')=(payment_status='COLLECTED'))
);
CREATE TRIGGER touch BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE INDEX customer_orders ON orders(user_id,created_at DESC,id DESC);
CREATE INDEX orders_expiring ON orders(expires_at,id) WHERE status='PENDING';
CREATE TABLE order_store_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  order_id uuid NOT NULL REFERENCES orders,
  store_id uuid NOT NULL REFERENCES stores,
  store_name text NOT NULL,
  subtotal bigint NOT NULL CHECK(subtotal>=0),
  UNIQUE(order_id,store_id),
  UNIQUE(id,store_id)
);
CREATE INDEX seller_order_groups ON order_store_groups(store_id,created_at DESC,id DESC);
CREATE TABLE order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  group_id uuid NOT NULL,
  store_id uuid NOT NULL,
  variant_id uuid NOT NULL REFERENCES product_variants,
  name text NOT NULL,
  sku text NOT NULL,
  color text NOT NULL,
  size text NOT NULL,
  quantity integer NOT NULL CHECK(quantity>0),
  unit_price bigint NOT NULL CHECK(unit_price>=0),
  FOREIGN KEY(group_id,store_id) REFERENCES order_store_groups(id,store_id)
);
CREATE TABLE stock_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders,
  stock_id uuid NOT NULL REFERENCES warehouse_stock,
  quantity integer NOT NULL CHECK(quantity>0),
  status text NOT NULL DEFAULT 'HELD' CHECK(status IN ('HELD','RELEASED','CONSUMED')),
  UNIQUE(order_id,stock_id)
);
CREATE TABLE order_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  order_id uuid NOT NULL REFERENCES orders,
  actor_id uuid REFERENCES users,
  status text NOT NULL,
  reason text
);
