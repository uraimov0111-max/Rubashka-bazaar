import type { PoolClient } from "pg";
import { check, field, uuid, type Body } from "./core.ts";
import { productImage } from "./media.ts";

export async function updateStore(db: PoolClient, store: string, body: Body) {
  const phone = field(body, "phone", 16);
  check(/^\+[1-9]\d{7,14}$/.test(phone), 400, "INVALID_PHONE");
  let hours: unknown = null;
  if (body.hours) {
    check(typeof body.hours === "string", 400, "INVALID_HOURS");
    try {
      hours = JSON.parse(body.hours);
    } catch {
      check(false, 400, "INVALID_HOURS");
    }
    check(
      Array.isArray(hours) &&
        hours.length <= 7 &&
        hours.every(
          (day) =>
            day &&
            typeof day === "object" &&
            Number.isInteger(day.day) &&
            day.day >= 1 &&
            day.day <= 7 &&
            /^([01]\d|2[0-3]):[0-5]\d$/.test(day.open) &&
            /^([01]\d|2[0-3]):[0-5]\d$/.test(day.close) &&
            day.open < day.close,
        ) &&
        new Set(hours.map((day) => day.day)).size === hours.length,
      400,
      "INVALID_HOURS",
    );
  }
  const result = await db.query(
    "UPDATE stores SET name=$2,region=$3,phone=$4,description=$5,hours=$6 WHERE id=$1 RETURNING *",
    [
      store,
      field(body, "name"),
      field(body, "region"),
      phone,
      field(body, "description", 5000),
      hours === null ? null : JSON.stringify(hours),
    ],
  );
  return result.rows[0];
}
export async function storeLocation(db: PoolClient, store: string, body: Body) {
  const coordinate = (name: string, max: number) => {
    const value = body[name];
    if (value === null || value === undefined || value === "") return null;
    check(
      typeof value === "number" &&
        Number.isFinite(value) &&
        Math.abs(value) <= max,
      400,
      "INVALID_COORDINATES",
    );
    return value;
  };
  const values = [
    store,
    field(body, "address", 1000),
    coordinate("latitude", 90),
    coordinate("longitude", 180),
  ];
  if (body.location_id) {
    const result = await db.query(
      "UPDATE store_locations SET address=$2,latitude=$3,longitude=$4 WHERE store_id=$1 AND id=$5 RETURNING *",
      [...values, uuid(body.location_id)],
    );
    check(result.rowCount, 403, "STORE_FORBIDDEN");
    return result.rows[0];
  }
  return (
    await db.query(
      "INSERT INTO store_locations(store_id,address,latitude,longitude) VALUES($1,$2,$3,$4) RETURNING *",
      values,
    )
  ).rows[0];
}
export async function storeArtwork(db: PoolClient, store: string, body: Body) {
  check(body.kind === "logo" || body.kind === "banner", 400, "INVALID_ARTWORK");
  const key = await productImage(body),
    column = body.kind === "logo" ? "logo_key" : "banner_key";
  await db.query("UPDATE stores SET " + column + "=$2 WHERE id=$1", [
    store,
    key,
  ]);
  return { key };
}
