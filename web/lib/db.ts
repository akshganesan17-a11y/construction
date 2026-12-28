import { SCHEMA } from "./schema";

type R = Record<string, any>;
export type Sql = <T = R>(text: string, params?: unknown[]) => Promise<T[]>;
export type Db = { q: Sql; tx: <T>(fn: (q: Sql) => Promise<T>) => Promise<T> };

async function open(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { default: pg } = await import("pg");
    const pool = new pg.Pool({ connectionString: url, max: 5 });
    const c = await pool.connect();
    try { // one server at a time may create tables
      await c.query("select pg_advisory_lock(727401)");
      await c.query(SCHEMA);
    } finally { await c.query("select pg_advisory_unlock(727401)"); c.release(); }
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
  await lite.exec(SCHEMA);
  return {
    q: async (t, p) => (await lite.query(t, p as any[])).rows as any,
    tx: (fn) => lite.transaction((x) => fn(async (t, p) => (await x.query(t, p as any[])).rows as any)) as any,
  };
}

const g = globalThis as unknown as { __db?: Promise<Db> };
export const db = () => (g.__db ??= open().catch((e) => { g.__db = undefined; throw e; }));
