import { MIGRATIONS } from "./schema";

type R = Record<string, any>;
export type Sql = <T = R>(text: string, params?: unknown[]) => Promise<T[]>;
export type Db = { q: Sql; tx: <T>(fn: (q: Sql) => Promise<T>) => Promise<T> };

async function migrate(run: (sql: string) => Promise<{ rows: any[] }>) {
  const has = (await run("select to_regclass('app_version') as t")).rows[0].t;
  const at = has ? (await run("select max(version)::int as v from app_version")).rows[0].v ?? 0 : 0;
  if (at >= MIGRATIONS.length) return;
  await run("begin");
  try {
    await run("select pg_advisory_xact_lock(727401)"); // one server at a time
    await run("create table if not exists app_version (version int primary key, at timestamptz not null default now()); alter table app_version enable row level security");
    const now = (await run("select max(version)::int as v from app_version")).rows[0].v ?? 0;
    for (let v = now; v < MIGRATIONS.length; v++) { await run(MIGRATIONS[v]); await run(`insert into app_version (version) values (${v + 1})`); }
    await run("commit");
  } catch (e) { await run("rollback"); throw e; }
}

/** Hosted databases are always reached over TLS. Set DATABASE_CA to the provider's certificate for a private certificate authority. */
export function connection(url: string) {
  const u = new URL(url), local = ["localhost", "127.0.0.1", "::1", ""].includes(u.hostname);
  u.searchParams.delete("sslmode");
  const ca = process.env.DATABASE_CA?.replace(/\\n/g, "\n");
  return { connectionString: u.toString(), ssl: local ? undefined : { rejectUnauthorized: true, ...(ca ? { ca } : {}) } };
}

async function open(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { default: pg } = await import("pg");
    const max = Number(process.env.DB_POOL_SIZE ?? 3);
    if(!Number.isInteger(max) || max<1 || max>50) throw Error("DB_POOL_SIZE must be between 1 and 50.");
    const pool = new pg.Pool({ ...connection(url), max, idleTimeoutMillis: 10000, connectionTimeoutMillis: 10000 });
    pool.on("error", () => {}); // an idle connection closed by the server is replaced on next use
    const c = await pool.connect();
    try { await migrate((t) => c.query(t)); } catch(e) { c.release(true); await pool.end(); throw e; }
    c.release();
    return {
      q: async (t, p) => (await pool.query(t, p as any[])).rows as any,
      tx: async (fn) => {
        const c = await pool.connect();
        try {
          await c.query("begin");
          const out = await fn(async (t, p) => (await c.query(t, p as any[])).rows as any);
          await c.query("commit");
          return out;
        } catch (e) { await c.query("rollback"); throw e; } finally { c.release(); }
      },
    };
  }
  if (process.env.NODE_ENV === "production" && !process.env.ALLOW_FILE_DB) throw new Error("DATABASE_URL is required in production.");
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = process.env.PGLITE_DIR ?? ".data/db";
  if (dir !== "memory://") (await import("node:fs")).mkdirSync(dir, { recursive: true });
  const lite = await PGlite.create(dir);
  await migrate(async (t) => (await lite.exec(t)).at(-1) as any ?? { rows: [] });
  return {
    q: async (t, p) => (await lite.query(t, p as any[])).rows as any,
    tx: (fn) => lite.transaction((x) => fn(async (t, p) => (await x.query(t, p as any[])).rows as any)) as any,
  };
}

const g = globalThis as unknown as { __db?: Promise<Db> };
export const db = () => (g.__db ??= open().catch((e) => { g.__db = undefined; throw e; }));
