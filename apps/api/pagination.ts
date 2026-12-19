import type { PoolClient } from "pg";
import { check } from "./core.ts";

export class Page {
  data: Record<string, unknown>[];
  meta: { total: number; page: number; limit: number };

  constructor(
    data: Record<string, unknown>[],
    meta: { total: number; page: number; limit: number },
  ) {
    this.data = data;
    this.meta = meta;
  }
}

export function pageOptions(params: URLSearchParams) {
  const read = (key: string, fallback: number, max: number) => {
    const raw = params.get(key);
    if (raw === null) return fallback;
    check(/^[1-9]\d{0,6}$/.test(raw) && Number(raw) <= max, 400, "INVALID_PAGINATION");
    return Number(raw);
  };
  return { page: read("page", 1, 100000), limit: read("limit", 24, 100) };
}

export async function paginate(db: PoolClient, sql: string, values: unknown[], params: URLSearchParams) {
  const { page, limit } = pageOptions(params);
  const n = values.length;
  const { rows: [row] } = await db.query(
    `WITH matched AS (${sql}) SELECT (SELECT count(*)::int FROM matched) total,
     coalesce((SELECT json_agg(row_to_json(page_row)) FROM (SELECT * FROM matched ORDER BY created_at DESC,id DESC LIMIT $${n + 1} OFFSET $${n + 2}) page_row),'[]') items`,
    [...values, limit, (page - 1) * limit],
  );
  return new Page(row.items, { total: row.total, page, limit });
}
