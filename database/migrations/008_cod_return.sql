-- COD orders can be returned after delivery only when the hub has received
-- the goods. The status history reason records the admin's confirmation.
ALTER TABLE orders DROP CONSTRAINT orders_status_check;
ALTER TABLE orders ADD CONSTRAINT orders_status_check
  CHECK(status IN ('PENDING','PACKING','DELIVERING','COMPLETED','CANCELLED','EXPIRED','RETURNED'));
