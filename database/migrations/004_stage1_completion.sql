ALTER TABLE idempotency_keys ADD COLUMN response jsonb;
CREATE INDEX admin_users_page ON users(created_at DESC,id DESC);
CREATE INDEX seller_products_page ON products(store_id,created_at DESC,id DESC);
CREATE INDEX seller_variants_page ON product_variants(store_id,created_at DESC,id DESC);
CREATE INDEX audit_page ON audit_logs(created_at DESC,id DESC);
CREATE INDEX product_image_key ON product_images(object_key);
CREATE INDEX variant_image_key ON variant_images(object_key);
CREATE TABLE rate_limit_buckets (
  subject text NOT NULL,
  bucket timestamptz NOT NULL,
  hits integer NOT NULL CHECK (hits > 0),
  PRIMARY KEY(subject,bucket)
);
CREATE INDEX rate_limit_expiry ON rate_limit_buckets(bucket);
