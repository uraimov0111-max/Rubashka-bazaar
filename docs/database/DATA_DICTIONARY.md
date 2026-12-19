# PostgreSQL Stage 1
Common fields: UUID id, created_at, updated_at.

### users

`phone text not null unique check(phone ~ '^\+[1-9][0-9]{7,14}$'), display_name text, blocked boolean not null default false, deleted_at timestamptz`

### roles

`name text not null unique`

### permissions

`name text not null unique`

### user_roles

`user_id uuid not null references users, role_id uuid not null references roles, unique(user_id,role_id)`

### role_permissions

`role_id uuid not null references roles, permission_id uuid not null references permissions, unique(role_id,permission_id)`

### auth_identities

`user_id uuid not null references users, provider text not null, subject text not null, unique(provider,subject)`

### user_sessions

`user_id uuid not null references users, refresh_digest text not null unique, expires_at timestamptz not null, revoked_at timestamptz`

### addresses

`user_id uuid not null references users, address text not null`

### otp_challenges

`phone text not null, code_digest text not null, attempts integer not null default 0 check(attempts>=0), expires_at timestamptz not null, used_at timestamptz`

### seller_applications

`user_id uuid not null references users, business_name text not null, address text not null, status text not null default 'DRAFT' check(status in ('DRAFT','SUBMITTED','UNDER_REVIEW','APPROVED','REJECTED')), reason text, check(status <> 'REJECTED' or nullif(trim(reason),'') is not null)`

### stores

`application_id uuid not null unique references seller_applications, name text not null, phone text, region text, description text, logo_key text, banner_key text, hours jsonb, status text not null default 'DRAFT' check(status in ('DRAFT','ACTIVE','SUSPENDED','ARCHIVED'))`

### store_members

`store_id uuid not null references stores, user_id uuid not null references users, unique(store_id,user_id)`

### store_locations

`store_id uuid not null references stores, address text not null, latitude numeric check(latitude between -90 and 90), longitude numeric check(longitude between -180 and 180), unique(store_id,id)`

### store_settings

`store_id uuid not null unique references stores, settings jsonb not null default '{}'`

### categories

`name text not null unique`

### brands

`name text not null unique`

### products

`store_id uuid not null references stores, category_id uuid not null references categories, brand_id uuid references brands, name text not null, description text not null, material text, status text not null default 'DRAFT' check(status in ('DRAFT','PENDING_REVIEW','APPROVED','REJECTED','PUBLISHED','ARCHIVED')), deleted_at timestamptz, unique(store_id,id)`

### product_variants

`store_id uuid not null, product_id uuid not null, sku text not null, color text not null, size text not null, price bigint not null check(price>=0), sale_price bigint check(sale_price>=0 and sale_price<price), currency text not null default 'UZS' check(currency='UZS'), active boolean not null default true, foreign key(store_id,product_id) references products(store_id,id), unique(store_id,sku), unique(product_id,color,size), unique(store_id,id)`

### product_images

`product_id uuid not null references products, object_key text not null, is_primary boolean not null default false, tryon boolean not null default false`

### variant_images

`variant_id uuid not null references product_variants, object_key text not null`

### product_attributes

`product_id uuid not null references products, name text not null, value text not null, unique(product_id,name)`

### size_charts

`product_id uuid not null unique references products, title text not null`

### size_chart_rows

`chart_id uuid not null references size_charts, size text not null, measurements_cm jsonb not null, unique(chart_id,size)`

### inventory

`store_id uuid not null, variant_id uuid not null, location_id uuid not null, on_hand_qty integer not null default 0 check(on_hand_qty>=0), reserved_qty integer not null default 0 check(reserved_qty between 0 and on_hand_qty), available_qty integer generated always as (on_hand_qty-reserved_qty) stored, foreign key(store_id,variant_id) references product_variants(store_id,id), foreign key(store_id,location_id) references store_locations(store_id,id), unique(variant_id,location_id)`

### inventory_movements

`inventory_id uuid not null references inventory, on_hand_delta integer not null, reserved_delta integer not null, resulting_qty integer not null, reason text not null`

### favorites

`user_id uuid not null references users, product_id uuid not null references products, unique(user_id,product_id)`

### carts

`user_id uuid not null unique references users`

### cart_items

`cart_id uuid not null references carts, variant_id uuid not null references product_variants, quantity integer not null check(quantity>0), seen_price bigint not null check(seen_price>=0), unique(cart_id,variant_id)`

### moderation_logs

`product_id uuid not null references products, actor_id uuid not null references users, decision text not null, reason text`

### audit_logs

`actor_id uuid references users, action text not null, resource_id uuid, request_id uuid not null`

### notifications

`user_id uuid not null references users, message text not null, read_at timestamptz`

### system_settings

`name text not null unique, value jsonb not null`

### outbox_events

`topic text not null, payload jsonb not null, delivered_at timestamptz`

### idempotency_keys

`user_id uuid not null references users, key text not null, request_digest text not null, unique(user_id,key)`

### feature_flags

`name text not null unique, enabled boolean not null default false`

### refresh_token_history

UUID id, session_id foreign key, unique SHA-256 digest, created_at, updated_at. Used refresh digests identify replay and revoke the session. Raw refresh tokens are excluded.
