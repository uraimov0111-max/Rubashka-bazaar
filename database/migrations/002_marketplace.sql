CREATE FUNCTION search_key(value text) RETURNS text IMMUTABLE PARALLEL SAFE LANGUAGE sql AS $$ SELECT translate(lower(value), chr(39)||'’‘ʻʼ', '') $$;
CREATE INDEX product_search ON products USING gin(to_tsvector('simple',search_key(name||' '||description)));
CREATE UNIQUE INDEX pending_seller ON seller_applications(user_id) WHERE status IN ('DRAFT','SUBMITTED','UNDER_REVIEW','APPROVED');
ALTER TABLE user_sessions ADD COLUMN mfa_verified boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN last_totp_step bigint;
CREATE INDEX price_filter ON product_variants((coalesce(sale_price,price))) WHERE active;
