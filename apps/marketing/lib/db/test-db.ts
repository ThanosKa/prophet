import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { inject } from "vitest";
import * as schema from "./schema";

export function openTestDb() {
  const emptyTables = new Blob([readFileSync(inject("emptyDatabasePath"))]);
  return drizzle(new PGlite({ loadDataDir: emptyTables }), { schema });
}
