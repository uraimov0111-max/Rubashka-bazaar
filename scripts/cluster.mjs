import path from "node:path";
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, writeFile, unlink, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import pg from "pg";
import Embedded from "embedded-postgres";
const exec = promisify(execFile);
class WindowsCluster {
  constructor(options) {
    this.options = options;
    const require = createRequire(import.meta.url);
    this.bin = path.resolve(
      path.dirname(require.resolve("@embedded-postgres/windows-x64")),
      "../native/bin",
    );
  }
  async initialise() {
    const dir = await mkdtemp(path.join(tmpdir(), "libos-init-")),
      file = path.join(dir, "pw");
    try {
      await writeFile(file, this.options.password, { mode: 0o600 });
      await exec(
        path.join(this.bin, "initdb.exe"),
        [
          "-D",
          this.options.databaseDir,
          "-U",
          this.options.user,
          "--pwfile=" + file,
          "--auth=scram-sha-256",
          ...this.options.initdbFlags,
        ],
        { windowsHide: true },
      );
    } finally {
      await unlink(file);
      await rmdir(dir);
    }
  }
  getPgClient() {
    return new pg.Client({
      host: "127.0.0.1",
      port: this.options.port,
      user: this.options.user,
      password: this.options.password,
      database: "postgres",
      connectionTimeoutMillis: 500,
    });
  }
  async start() {
    const child = spawn(
      path.join(this.bin, "postgres.exe"),
      [
        "-D",
        this.options.databaseDir,
        "-p",
        String(this.options.port),
        "-h",
        "127.0.0.1",
      ],
      { windowsHide: true, stdio: ["ignore", "ignore", "pipe"] },
    );
    this.child = child;
    let error = "";
    child.stderr.on("data", (d) => {
      error = (error + d).slice(-2500);
    });
    for (let attempt = 0; attempt < 100; attempt++) {
      if (child.exitCode !== null) throw Error(error);
      const db = this.getPgClient();
      try {
        await db.connect();
        const {
          rows: [row],
        } = await db.query("show data_directory");
        if (
          path.resolve(row.data_directory) !==
          path.resolve(this.options.databaseDir)
        )
          throw Error("Port occupied");
        return;
      } catch (e) {
        if (e.message === "Port occupied") throw e;
      } finally {
        await db.end().catch(() => {});
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    throw Error("PostgreSQL startup timed out. " + error);
  }
  async createDatabase(name) {
    if (!["libos_dev", "libos_test"].includes(name) && !/^libos_test_[0-9a-f]{32}$/.test(name))
      throw Error("Invalid local database name");
    const db = this.getPgClient();
    await db.connect();
    try {
      await db.query("CREATE DATABASE " + name);
    } finally {
      await db.end();
    }
  }
  async stop() {
    if (this.child && this.child.exitCode === null)
      await exec(
        path.join(this.bin, "pg_ctl.exe"),
        ["-D", this.options.databaseDir, "-m", "fast", "stop"],
        { windowsHide: true },
      );
  }
}
export default process.platform === "win32" ? WindowsCluster : Embedded;
