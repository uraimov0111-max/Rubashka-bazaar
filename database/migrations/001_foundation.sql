CREATE FUNCTION touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.updated_at := clock_timestamp(); RETURN NEW; END $$;

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  phone text not null unique check(phone ~ '^\+[1-9][0-9]{7,14}$'),
  display_name text,
  blocked boolean not null default false,
  deleted_at timestamptz
);
CREATE TRIGGER touch BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  name text not null unique
);
CREATE TRIGGER touch BEFORE UPDATE ON roles FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  name text not null unique
);
CREATE TRIGGER touch BEFORE UPDATE ON permissions FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  user_id uuid not null references users,
  role_id uuid not null references roles,
  unique(user_id,role_id)
);
CREATE TRIGGER touch BEFORE UPDATE ON user_roles FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE role_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  role_id uuid not null references roles,
  permission_id uuid not null references permissions,
  unique(role_id,permission_id)
);
CREATE TRIGGER touch BEFORE UPDATE ON role_permissions FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE auth_identities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  user_id uuid not null references users,
  provider text not null,
  subject text not null,
  unique(provider,subject)
);
CREATE TRIGGER touch BEFORE UPDATE ON auth_identities FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE user_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  user_id uuid not null references users,
  refresh_digest text not null unique,
  expires_at timestamptz not null,
  revoked_at timestamptz
);
CREATE TRIGGER touch BEFORE UPDATE ON user_sessions FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  user_id uuid not null references users,
  address text not null
);
CREATE TRIGGER touch BEFORE UPDATE ON addresses FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE otp_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  phone text not null,
  code_digest text not null,
  attempts integer not null default 0 check(attempts>=0),
  expires_at timestamptz not null,
  used_at timestamptz
);
CREATE TRIGGER touch BEFORE UPDATE ON otp_challenges FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE seller_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  user_id uuid not null references users,
  business_name text not null,
  address text not null,
  status text not null default 'DRAFT' check(status in ('DRAFT','SUBMITTED','UNDER_REVIEW','APPROVED','REJECTED')),
  reason text,
  check(status <> 'REJECTED' or nullif(trim(reason),'') is not null)
);
CREATE TRIGGER touch BEFORE UPDATE ON seller_applications FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE stores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  application_id uuid not null unique references seller_applications,
  name text not null,
  phone text,
  region text,
  description text,
  logo_key text,
  banner_key text,
  hours jsonb,
  status text not null default 'DRAFT' check(status in ('DRAFT','ACTIVE','SUSPENDED','ARCHIVED'))
);
CREATE TRIGGER touch BEFORE UPDATE ON stores FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE store_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  store_id uuid not null references stores,
  user_id uuid not null references users,
  unique(store_id,user_id)
);
CREATE TRIGGER touch BEFORE UPDATE ON store_members FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE store_locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  store_id uuid not null references stores,
  address text not null,
  latitude numeric check(latitude between -90 and 90),
  longitude numeric check(longitude between -180 and 180),
  unique(store_id,id)
);
CREATE TRIGGER touch BEFORE UPDATE ON store_locations FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE store_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  store_id uuid not null unique references stores,
  settings jsonb not null default '{}'
);
CREATE TRIGGER touch BEFORE UPDATE ON store_settings FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  name text not null unique
);
CREATE TRIGGER touch BEFORE UPDATE ON categories FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE brands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  name text not null unique
);
CREATE TRIGGER touch BEFORE UPDATE ON brands FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  store_id uuid not null references stores,
  category_id uuid not null references categories,
  brand_id uuid references brands,
  name text not null,
  description text not null,
  material text,
  status text not null default 'DRAFT' check(status in ('DRAFT','PENDING_REVIEW','APPROVED','REJECTED','PUBLISHED','ARCHIVED')),
  deleted_at timestamptz,
  unique(store_id,id)
);
CREATE TRIGGER touch BEFORE UPDATE ON products FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE product_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  store_id uuid not null,
  product_id uuid not null,
  sku text not null,
  color text not null,
  size text not null,
  price bigint not null check(price>=0),
  sale_price bigint check(sale_price>=0 and sale_price<price),
  currency text not null default 'UZS' check(currency='UZS'),
  active boolean not null default true,
  foreign key(store_id,product_id) references products(store_id,id),
  unique(store_id,sku),
  unique(product_id,color,size),
  unique(store_id,id)
);
CREATE TRIGGER touch BEFORE UPDATE ON product_variants FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE product_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  product_id uuid not null references products,
  object_key text not null,
  is_primary boolean not null default false,
  tryon boolean not null default false
);
CREATE TRIGGER touch BEFORE UPDATE ON product_images FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE variant_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  variant_id uuid not null references product_variants,
  object_key text not null
);
CREATE TRIGGER touch BEFORE UPDATE ON variant_images FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE product_attributes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  product_id uuid not null references products,
  name text not null,
  value text not null,
  unique(product_id,name)
);
CREATE TRIGGER touch BEFORE UPDATE ON product_attributes FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE size_charts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  product_id uuid not null unique references products,
  title text not null
);
CREATE TRIGGER touch BEFORE UPDATE ON size_charts FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE size_chart_rows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  chart_id uuid not null references size_charts,
  size text not null,
  measurements_cm jsonb not null,
  unique(chart_id,size)
);
CREATE TRIGGER touch BEFORE UPDATE ON size_chart_rows FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE inventory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  store_id uuid not null,
  variant_id uuid not null,
  location_id uuid not null,
  on_hand_qty integer not null default 0 check(on_hand_qty>=0),
  reserved_qty integer not null default 0 check(reserved_qty between 0 and on_hand_qty),
  available_qty integer generated always as (on_hand_qty-reserved_qty) stored,
  foreign key(store_id,variant_id) references product_variants(store_id,id),
  foreign key(store_id,location_id) references store_locations(store_id,id),
  unique(variant_id,location_id)
);
CREATE TRIGGER touch BEFORE UPDATE ON inventory FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE inventory_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  inventory_id uuid not null references inventory,
  on_hand_delta integer not null,
  reserved_delta integer not null,
  resulting_qty integer not null,
  reason text not null
);
CREATE TRIGGER touch BEFORE UPDATE ON inventory_movements FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE favorites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  user_id uuid not null references users,
  product_id uuid not null references products,
  unique(user_id,product_id)
);
CREATE TRIGGER touch BEFORE UPDATE ON favorites FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE carts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  user_id uuid not null unique references users
);
CREATE TRIGGER touch BEFORE UPDATE ON carts FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE cart_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  cart_id uuid not null references carts,
  variant_id uuid not null references product_variants,
  quantity integer not null check(quantity>0),
  seen_price bigint not null check(seen_price>=0),
  unique(cart_id,variant_id)
);
CREATE TRIGGER touch BEFORE UPDATE ON cart_items FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE moderation_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  product_id uuid not null references products,
  actor_id uuid not null references users,
  decision text not null,
  reason text
);
CREATE TRIGGER touch BEFORE UPDATE ON moderation_logs FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  actor_id uuid references users,
  action text not null,
  resource_id uuid,
  request_id uuid not null
);
CREATE TRIGGER touch BEFORE UPDATE ON audit_logs FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  user_id uuid not null references users,
  message text not null,
  read_at timestamptz
);
CREATE TRIGGER touch BEFORE UPDATE ON notifications FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE system_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  name text not null unique,
  value jsonb not null
);
CREATE TRIGGER touch BEFORE UPDATE ON system_settings FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE outbox_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  topic text not null,
  payload jsonb not null,
  delivered_at timestamptz
);
CREATE TRIGGER touch BEFORE UPDATE ON outbox_events FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE idempotency_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  user_id uuid not null references users,
  key text not null,
  request_digest text not null,
  unique(user_id,key)
);
CREATE TRIGGER touch BEFORE UPDATE ON idempotency_keys FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE feature_flags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  name text not null unique,
  enabled boolean not null default false
);
CREATE TRIGGER touch BEFORE UPDATE ON feature_flags FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE UNIQUE INDEX one_primary_image ON product_images(product_id) WHERE is_primary;
CREATE INDEX catalog_page ON products(status,created_at DESC,id);
CREATE INDEX variant_lookup ON product_variants(product_id,color,size);
CREATE INDEX movement_history ON inventory_movements(inventory_id,created_at DESC);
CREATE INDEX member_lookup ON store_members(user_id,store_id);
CREATE INDEX otp_lookup ON otp_challenges(phone,created_at DESC);
INSERT INTO roles(name) VALUES ('CUSTOMER'),('SELLER'),('MODERATOR'),('SUPER_ADMIN');
CREATE FUNCTION record_inventory_change() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE physical integer := NEW.on_hand_qty; reserved integer := NEW.reserved_qty;
BEGIN
 IF TG_OP='UPDATE' THEN
   physical := physical - OLD.on_hand_qty;
   reserved := reserved - OLD.reserved_qty;
   IF physical=0 AND reserved=0 THEN RETURN NEW; END IF;
 END IF;
 INSERT INTO inventory_movements(inventory_id,on_hand_delta,reserved_delta,resulting_qty,reason)
 VALUES(NEW.id,physical,reserved,NEW.on_hand_qty,coalesce(nullif(current_setting('libos.movement_reason',true),''),TG_OP));
 RETURN NEW;
END $$;
CREATE TRIGGER stock_history AFTER INSERT OR UPDATE OF on_hand_qty,reserved_qty ON inventory FOR EACH ROW EXECUTE FUNCTION record_inventory_change();
CREATE VIEW public_products AS SELECT p.* FROM products p JOIN stores s ON s.id=p.store_id WHERE s.status='ACTIVE' AND p.status='PUBLISHED' AND p.deleted_at IS NULL;
