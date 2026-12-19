import { mkdir, readFile, writeFile, unlink, readdir, stat } from "node:fs/promises";
import { AsyncLocalStorage } from "node:async_hooks";
import path from "node:path";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
} from "@aws-sdk/client-s3";
import { check, type Body } from "./core.ts";
import type { PoolClient } from "pg";
type Zone = "public" | "private";
interface ObjectStorage {
  put(zone: Zone, key: string, bytes: Buffer): Promise<void>;
  get(zone: Zone, key: string): Promise<Uint8Array>;
  remove(zone: Zone, key: string): Promise<void>;
  list(zone: Zone): AsyncIterable<{ key: string; modified: Date }>;
}
class LocalStorage implements ObjectStorage {
  root = path.resolve(process.env.MEDIA_ROOT || ".local/media");
  async put(zone: Zone, key: string, bytes: Buffer) {
    const dir = path.join(this.root, zone);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, key), bytes, { flag: "wx" });
  }
  get(zone: Zone, key: string) {
    return readFile(path.join(this.root, zone, key));
  }
  async remove(zone: Zone, key: string) {
    await unlink(path.join(this.root, zone, key)).catch(error => { if (error.code !== "ENOENT") throw error; });
  }
  async *list(zone: Zone) {
    const dir=path.join(this.root,zone);
    let names: string[];
    try { names=await readdir(dir); } catch(error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return; throw error; }
    for (const key of names) {
      if (!/^[0-9a-f-]{36}(-thumb)?\.webp$/.test(key)) continue;
      const info=await stat(path.join(dir,key));
      if(info.isFile())yield {key,modified:info.mtime};
    }
  }
}
class S3Storage implements ObjectStorage {
  client = new S3Client({
    region: process.env.AWS_REGION || "us-east-1",
    endpoint: process.env.S3_ENDPOINT,
    forcePathStyle: true,
  });
  bucket(zone: Zone) {
    const bucket =
      zone === "public"
        ? process.env.PUBLIC_MEDIA_BUCKET
        : process.env.PRIVATE_AI_BUCKET;
    check(
      bucket &&
        process.env.PUBLIC_MEDIA_BUCKET !== process.env.PRIVATE_AI_BUCKET,
      500,
      "BUCKET_CONFIG",
    );
    return bucket;
  }
  async put(zone: Zone, key: string, bytes: Buffer) {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket(zone),
        Key: key,
        Body: bytes,
        ContentType: "image/webp",
      }),
    );
  }
  async get(zone: Zone, key: string) {
    const response = await this.client.send(
      new GetObjectCommand({ Bucket: this.bucket(zone), Key: key }),
    );
    check(response.Body, 404, "MISSING_IMAGE");
    return response.Body.transformToByteArray();
  }
  async remove(zone: Zone, key: string) {
    await this.client.send(new DeleteObjectCommand({Bucket:this.bucket(zone),Key:key}));
  }
  async *list(zone: Zone) {
    let continuation: string | undefined;
    do {
      const page=await this.client.send(new ListObjectsV2Command({Bucket:this.bucket(zone),ContinuationToken:continuation}));
      for(const item of page.Contents || []) if(item.Key && item.LastModified)yield {key:item.Key,modified:item.LastModified};
      continuation=page.IsTruncated?page.NextContinuationToken:undefined;
    } while(continuation);
  }
}
const writes = new AsyncLocalStorage<string[]>();
export const withMediaTracking = <T>(run: () => Promise<T>) => writes.run([], run);
export async function rollbackMedia() {
  const keys=writes.getStore() || [];
  const results=await Promise.allSettled(keys.map(key => storage.remove("public",key)));
  if(results.some(result=>result.status==="rejected")) console.error(JSON.stringify({event:"media_cleanup_failed",count:results.filter(result=>result.status==="rejected").length}));
  keys.length=0;
}
export async function cleanupMedia(db: PoolClient, apply = false, minAgeMs = 86400000) {
  let candidates=0, removed=0;
  const before=Date.now()-minAgeMs;
  for await(const object of storage.list("public")) {
    if(!/^[0-9a-f-]{36}(-thumb)?\.webp$/.test(object.key)||object.modified.getTime()>before)continue;
    const key=object.key.replace("-thumb.webp",".webp");
    const linked=await db.query("SELECT 1 FROM product_images WHERE object_key=$1 UNION ALL SELECT 1 FROM variant_images WHERE object_key=$1 UNION ALL SELECT 1 FROM stores WHERE logo_key=$1 OR banner_key=$1",[key]);
    if(linked.rowCount)continue;
    candidates++;
    if(apply){await storage.remove("public",object.key);removed++;}
  }
  return {apply,candidates,removed,min_age_hours:minAgeMs/3600000};
}
const storage: ObjectStorage =
  process.env.MEDIA_DRIVER === "s3" ? new S3Storage() : new LocalStorage();
check(
  process.env.NODE_ENV !== "production" || process.env.MEDIA_DRIVER === "s3",
  500,
  "OBJECT_STORAGE_REQUIRED",
);
export async function productImage(b: Body) {
  check(
    typeof b.image === "string" &&
      b.image.length <= 7000000 &&
      /^[A-Za-z0-9+/]+={0,2}$/.test(b.image),
    400,
    "INVALID_IMAGE",
  );
  const bytes = Buffer.from(b.image, "base64");
  check(bytes.length <= 5 * 1024 * 1024, 413, "IMAGE_SIZE");
  const options = { limitInputPixels: 24000000, failOn: "error" as const };
  let full: Buffer, thumb: Buffer;
  try {
    const image = sharp(bytes, options);
    const meta = await image.metadata();
    check(
      ["jpeg", "webp", "png"].includes(meta.format || "") &&
        b.mime === "image/" + meta.format &&
        (meta.pages ?? 1) === 1,
      415,
      "IMAGE_TYPE",
    );
    full = await image
      .rotate()
      .resize({
        width: 1600,
        height: 1600,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 84 })
      .toBuffer();
    thumb = await sharp(full)
      .resize({ width: 400, withoutEnlargement: true })
      .webp({ quality: 75 })
      .toBuffer();
  } catch {
    throw new (await import("./core.ts")).ApiError(415, "INVALID_IMAGE");
  }
  const id = randomUUID();
  await storage.put("public", id + ".webp", full);
  writes.getStore()?.push(id + ".webp");
  await storage.put("public", id + "-thumb.webp", thumb);
  writes.getStore()?.push(id + "-thumb.webp");
  return id + ".webp";
}
export async function getImage(key: string) {
  check(/^[0-9a-f-]{36}(-thumb)?\.webp$/.test(key), 404, "MISSING_IMAGE");
  const bundled = /^72620000-0000-4000-8001-0000000000(0[1-9]|1[0-6])(-thumb)?\.webp$/.exec(key);
  if (bundled) {
    const number = Number(bundled[1]);
    const filename = number > 8 ? (number - 8) + "-flat.webp" : number + ".webp";
    const bytes = await readFile(new URL("../web/images/" + filename, import.meta.url));
    return bundled[2] ? sharp(bytes).resize({ width: 400, withoutEnlargement: true }).webp({ quality: 75 }).toBuffer() : bytes;
  }
  return storage.get("public", key);
}
