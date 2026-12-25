import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { generateDrizzleJson, generateMigration } from "drizzle-kit/api";
import type { TestProject } from "vitest/node";
import * as schema from "./lib/db/schema";

declare module "vitest" {
  // oxlint-disable-next-line typescript/consistent-type-definitions -- Vitest reads this by merging it into its own interface
  export interface ProvidedContext {
    emptyDatabasePath: string;
  }
}

export async function setup(project: TestProject) {
  const client = new PGlite();
  const statements = await generateMigration(
    generateDrizzleJson({}),
    generateDrizzleJson(schema),
  );
  for (const statement of statements) await client.exec(statement);
  const dump = await client.dumpDataDir("none");
  await client.close();

  const dir = mkdtempSync(join(tmpdir(), "prophet-test-db-"));
  const path = join(dir, "empty.tar");
  writeFileSync(path, Buffer.from(await dump.arrayBuffer()));
  project.provide("emptyDatabasePath", path);

  return () => rmSync(dir, { recursive: true, force: true });
}
