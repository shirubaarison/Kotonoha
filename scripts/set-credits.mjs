#!/usr/bin/env node
import dotenv from "dotenv";
import pg from "pg";

dotenv.config({ path: ".env.local" });
dotenv.config();

const rawUrl =
  process.env.DATABASE_URL_POOLED ||
  process.env.DATABASE_URL ||
  "postgresql://outputlab:outputlab@localhost:5432/outputlab";

const connectionString =
  rawUrl.includes("sslmode=require") && !rawUrl.includes("uselibpqcompat=")
    ? rawUrl.replace(/sslmode=require\b/g, "sslmode=verify-full")
    : rawUrl;

const [, , arg1, arg2] = process.argv;

if (!arg1 || arg1 === "--help" || arg1 === "-h") {
  console.log(`Usage:
  pnpm credits:set --list
  pnpm credits:set <email> <usd-amount>   # e.g. pnpm credits:set you@example.com 5
  pnpm credits:set <email> default        # reset limit to USER_CREDIT_LIMIT_USD env default
  pnpm credits:reset <email>              # reset a user's used credits back to $0.00`);
  process.exit(0);
}

const pool = new pg.Pool({ connectionString, max: 2 });

try {
  if (arg1 === "--reset-used") {
    const email = arg2?.trim();
    if (!email) {
      console.error("Missing email. Example: pnpm credits:reset you@example.com");
      process.exit(1);
    }

    const userRes = await pool.query(
      `SELECT id, email, name FROM users WHERE lower(email) = lower($1) LIMIT 1`,
      [email]
    );
    if (userRes.rowCount === 0) {
      console.error(`No user found with email: ${email}`);
      console.error("Run `pnpm credits:set --list` to see registered users.");
      process.exit(1);
    }

    const u = userRes.rows[0];
    const delRes = await pool.query(
      `DELETE FROM api_usage_logs WHERE user_id = $1 RETURNING estimated_cost_usd`,
      [u.id]
    );
    const clearedUsd = delRes.rows.reduce(
      (sum, r) => sum + Number(r.estimated_cost_usd || 0),
      0
    );
    console.log(
      `Reset used credits for ${u.email} (${u.name}): cleared ${delRes.rowCount} usage log(s) ($${clearedUsd.toFixed(4)}) -> used = $0.0000`
    );
    process.exit(0);
  }

  if (arg1 === "--list") {
    const res = await pool.query(`
      SELECT
        u.email,
        u.name,
        u.credit_limit_usd,
        COALESCE(SUM(l.estimated_cost_usd), 0) AS used_usd
      FROM users u
      LEFT JOIN api_usage_logs l ON l.user_id = u.id
      GROUP BY u.id
      ORDER BY u.created_at DESC
      LIMIT 50
    `);
    for (const row of res.rows) {
      const limit =
        row.credit_limit_usd === null
          ? `default ($${process.env.USER_CREDIT_LIMIT_USD ?? "2"})`
          : `$${Number(row.credit_limit_usd).toFixed(2)}`;
      console.log(
        `${row.email || "(no email)"} | ${row.name} | used: $${Number(row.used_usd).toFixed(4)} | limit: ${limit}`
      );
    }
    process.exit(0);
  }

  const email = arg1.trim();
  if (!arg2) {
    console.error("Missing amount. Example: pnpm credits:set you@example.com 5");
    process.exit(1);
  }

  const isDefault = arg2.trim().toLowerCase() === "default";
  const amount = isDefault ? null : Number(arg2);
  if (!isDefault && (!Number.isFinite(amount) || amount < 0)) {
    console.error("Amount must be a non-negative number or 'default'.");
    process.exit(1);
  }

  const res = await pool.query(
    `UPDATE users SET credit_limit_usd = $1 WHERE lower(email) = lower($2) RETURNING id, email, name, credit_limit_usd`,
    [amount, email]
  );

  if (res.rowCount === 0) {
    console.error(`No user found with email: ${email}`);
    console.error("Run `pnpm credits:set --list` to see registered users.");
    process.exit(1);
  }

  const u = res.rows[0];
  console.log(
    `Updated ${u.email} (${u.name}) -> credit_limit_usd = ${
      u.credit_limit_usd === null ? "default" : `$${Number(u.credit_limit_usd).toFixed(2)}`
    }`
  );
} finally {
  await pool.end();
}
