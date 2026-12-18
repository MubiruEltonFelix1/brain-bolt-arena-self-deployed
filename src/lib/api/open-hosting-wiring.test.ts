import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..", "..");
const MIGRATION = readFileSync(
  join(ROOT, "supabase", "migrations", "20261010000000_open_hosting_setting.sql"),
  "utf8",
);
const MARKERS = readFileSync(join(ROOT, "scripts", "migration-markers.mjs"), "utf8");
const HOST_STATUS = readFileSync(join(ROOT, "src", "hooks", "use-host-status.ts"), "utf8");
const USERS_SECTION = readFileSync(
  join(ROOT, "src", "components", "admin", "UsersSection.tsx"),
  "utf8",
);

describe("open hosting migration and wiring", () => {
  test("migration adds open_hosting_enabled and admin RPC", () => {
    expect(MIGRATION).toMatch(/ADD COLUMN IF NOT EXISTS open_hosting_enabled boolean NOT NULL DEFAULT false/);
    expect(MIGRATION).toMatch(/CREATE OR REPLACE FUNCTION public\.is_open_hosting_enabled\(\)/);
    expect(MIGRATION).toMatch(/CREATE OR REPLACE FUNCTION public\.admin_set_open_hosting\(p_enabled boolean\)/);
    expect(MIGRATION).toMatch(/IF NOT public\.is_admin\(\) THEN/);
  });

  test("migration wires is_open_hosting_enabled into all host gates and preserves AI prep arms", () => {
    expect(MIGRATION).toMatch(/CREATE OR REPLACE FUNCTION public\.is_authorized_host\(\)[\s\S]*is_open_hosting_enabled\(\)/);
    expect(MIGRATION).toMatch(/CREATE OR REPLACE FUNCTION public\.enforce_host_authorization\(\)[\s\S]*is_open_hosting_enabled\(\)/);
    expect(MIGRATION).toMatch(/CREATE OR REPLACE FUNCTION public\.can\([\s\S]*is_open_hosting_enabled\(\)/);
    expect(MIGRATION).toMatch(/Phase 10 AI Quiz Preparation/);
    expect(MIGRATION).toMatch(/ai\.prep_publish/);
  });

  test("migration-markers.mjs has an entry for 20261010000000_open_hosting_setting.sql", () => {
    expect(MARKERS).toMatch(/20261010000000_open_hosting_setting\.sql/);
  });

  test("useHostStatus reads open_hosting_enabled and includes it in canHost", () => {
    expect(HOST_STATUS).toMatch(/open_hosting_enabled/);
    expect(HOST_STATUS).toMatch(/canHost:\s*isAdmin \|\| hasHostRole \|\| isActive \|\| openHostingEnabled/);
  });

  test("UsersSection includes OpenHostingPanel calling admin_set_open_hosting", () => {
    expect(USERS_SECTION).toMatch(/OpenHostingPanel/);
    expect(USERS_SECTION).toMatch(/admin_set_open_hosting/);
  });
});
