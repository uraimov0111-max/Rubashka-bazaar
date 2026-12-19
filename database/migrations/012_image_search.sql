ALTER TABLE product_images ADD COLUMN visual_features smallint[]
  CHECK (cardinality(visual_features)=48);
CREATE INDEX product_images_pending_features ON product_images(object_key) WHERE visual_features IS NULL;
