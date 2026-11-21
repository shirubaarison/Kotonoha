import dotenv from "dotenv";
import { defineConfig } from "drizzle-kit";

dotenv.config({ path: ".env.local" });
dotenv.config();

const rawUrl =
  process.env.DATABASE_URL ??
  "postgresql://outputlab:outputlab@localhost:5432/outputlab";

const url =
  rawUrl.includes("sslmode=require") && !rawUrl.includes("uselibpqcompat=")
    ? rawUrl.replace(/sslmode=require\b/g, "sslmode=verify-full")
    : rawUrl;

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url,
  },
});
