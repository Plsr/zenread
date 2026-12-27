import assert from "node:assert/strict";
import { test } from "node:test";
import { ESLint } from "eslint";

// With the project's real configuration
const eslint = new ESLint();

const problems = async (filePath, code) => {
  const [{ messages }] = await eslint.lintText(code, { filePath });
  assert.ok(!messages.some(({ fatal }) => fatal), messages[0]?.message);
  return messages.map(({ ruleId }) => ruleId).filter((id) => id?.startsWith("zenread/"));
};

const allowed = (filePath, code) =>
  test(`${filePath} may: ${code}`, async () =>
    assert.deepEqual(await problems(filePath, code), []));

const refused = (rule, filePath, code) =>
  test(`${filePath} must not: ${code}`, async () =>
    assert.deepEqual([...new Set(await problems(filePath, code))], [`zenread/${rule}`]));

const account = "app/(authenticated)/account/page.tsx";
const accountService = `data/services/${account.replace(".tsx", ".service.ts")}`;

allowed(account, `import { a } from "@/data/services/app/(authenticated)/account/page.service";`);
allowed(account, `import type { Channel } from "@/lib/types";`);
allowed(accountService, `import { a } from "@/data/context/session";`);
allowed(accountService, `import { a } from "@/data/repositories/settings.repo";`);
allowed("data/context/refresh.ts", `import { a } from "@/data/repositories/feeds.repo";`);
allowed("data/repositories/items.repo.ts", `import { db } from "@/lib/db";`);
allowed("lib/db/client.ts", `import { Pool } from "pg";`);
allowed(account, `import { cn } from "@/lib/utils";`);
allowed(accountService, `import { LoadError } from "@/lib/feeds/LoadError";`);
allowed("components/blocks/A.tsx", `import { markRead } from "@/actions";`);

for (const [file, code] of [
  [account, `import { a } from "@/data/repositories/items.repo";`],
  [account, `import { a } from "../../../data/repositories/items.repo";`],
  [account, `const a = () => import("@/data/repositories/items");`],
  [account, `const a = require("@/lib/db");`],
  [account, `export { a } from "@/lib/db";`],
  [account, `import { a } from "@/data/context/session";`],
  [account, `import type { A } from "@/lib/db/items";`],
  ["actions.ts", `import { db } from "./lib/db";`],
  ["lib/a.ts", `import { db } from "@/lib/db/index.ts";`],
  [accountService, `import { db } from "@/lib/db";`],
  [accountService, `import { a } from "@/lib/web/fetchUrl";`],
  [accountService, `import { a } from "@/data/services/app/page.service";`],
  [accountService, `import { redirect } from "next/navigation";`],
  ["data/context/a.ts", `import { db } from "../../lib/db";`],
  ["data/context/a.ts", `import { a } from "../services/app/page.service";`],
  ["data/repositories/a.repo.ts", `import { a } from "../context/session";`],
  ["data/repositories/a.repo.ts", `import { Pool } from "pg";`],
  ["data/repositories/a.repo.ts", `import { a } from "@/components/blocks/feed";`],
  // Only services, context and repositories, and named as such
  ["data/helpers/a.ts", `export const a = 1;`],
  ["data/feeds/a.ts", `export const a = 1;`],
  ["data/types.ts", `export const a = 1;`],
  ["data/repositories/a.ts", `export const a = 1;`],
  ["data/services/app/page.ts", `export const a = 1;`],
  ["lib/feeds/a.ts", `import { a } from "../web/fetchUrl.ts";`],
  ["lib/db/a.ts", `import { a } from "@/data/repositories/items.repo";`],
  [account, `import { a } from "@/lib/feeds/sanitize";`],
]) {
  refused("layers", file, code);
}

const site = "one-service-per-call-site";
const markRead = `import { markRead as service } from "@/data/services/actions/markRead.service";`;
allowed("actions.ts", `${markRead} export const markRead = async () => service(1);`);
refused(site, "actions.ts", `${markRead} export const other = async () => service(1);`);
refused(site, "actions.ts", `${markRead} const helper = () => service(1);`);
refused(site, "actions.ts", `import { a } from "@/data/services/app/page.service"; export const page = () => a();`);
refused(site, account, `import { a } from "@/data/services/app/page.service";`);
refused(site, "components/blocks/A.tsx", `import { a } from "@/data/services/app/page.service";`);
refused(site, "data/services/app/nowhere/page.service.ts", `export const a = 1;`);

refused("no-sql", "data/repositories/a.repo.ts", "export const a = `\n  SELECT * FROM items`;");
refused("no-sql", "data/repositories/a.repo.ts", `export const a = (x) => x.query("select 1");`);
refused("no-sql", "actions.ts", `export const a = "DELETE FROM items";`);
allowed("lib/db/a.ts", `export const a = (sql) => sql.query("SELECT 1");`);
allowed("components/blocks/A.tsx", `export const A = () => <p title="Select a feed">Select one</p>;`);
