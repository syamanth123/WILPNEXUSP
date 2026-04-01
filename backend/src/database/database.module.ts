import { Module } from "@nestjs/common";
import { Pool } from "pg";

function parseBool(v: any, def = false) {
  if (v === undefined || v === null) return def;
  const s = String(v).toLowerCase().trim();
  return s === "true" || s === "1" || s === "yes";
}

@Module({
  providers: [
    {
      provide: "PG_POOL",
      useFactory: async () => {
        const host = process.env.PG_HOST || "127.0.0.1";
        const port = Number(process.env.PG_PORT || 5432);
        const user = process.env.PG_USER || "postgres";
        const password = process.env.PG_PASSWORD || "";
        const sslEnabled = parseBool(process.env.PG_SSL, false);

        // ✅ MUST connect to EXACT DB name from env (NO FALLBACKS)
        const database = String(process.env.PG_DATABASE || "").trim();
        if (!database) {
          throw new Error("PG_DATABASE is missing in .env (example: doubt_clearing.db)");
        }

        const pool = new Pool({
          host,
          port,
          user,
          password,
          database,
          ssl: sslEnabled ? { rejectUnauthorized: false } : false,
        });

        // fail fast
        await pool.query("SELECT 1");

        pool.on("error", (err) => {
          console.error("❌ Unexpected PG pool error:", err);
        });
        return pool;
      },
    },
  ],
  exports: ["PG_POOL"],
})
export class DatabaseModule {}
