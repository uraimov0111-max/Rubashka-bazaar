ALTER TABLE products
  ADD COLUMN audience text CHECK(audience IS NULL OR audience IN ('women','men','kids')),
  ADD COLUMN demo_rating numeric(2,1) CHECK(demo_rating IS NULL OR demo_rating BETWEEN 0 AND 5),
  ADD COLUMN demo_reviews integer CHECK(demo_reviews IS NULL OR demo_reviews>=0),
  ADD COLUMN demo_rank integer;

CREATE OR REPLACE VIEW public_products AS
  SELECT p.* FROM products p JOIN stores s ON s.id=p.store_id
  WHERE s.status='ACTIVE' AND p.status='PUBLISHED' AND p.deleted_at IS NULL;
