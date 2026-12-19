-- Initial tariff authorized by the project owner: 3,500 UZS per kilometer.
-- No minimum charge was specified. The hub must still be selected by an admin.
INSERT INTO system_settings(name,value)
VALUES('delivery_config','{"per_km_uzs":3500,"minimum_uzs":0}'::jsonb)
ON CONFLICT(name) DO UPDATE SET value=system_settings.value||'{"per_km_uzs":3500}'::jsonb;
