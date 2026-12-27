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
const accountService = `data/services/${account.replace("tsx", "ts")}`;

allowed(account, `import { a } from "@/data/services/app/(authenticated)/account/page";`);
allowed(account, `import type { Channel } from "@/data/types";`);
allowed(accountService, `import { a } from "@/data/context/session";`);
allowed(accountService, `import { a } from "@/data/repositories/settings";`);
allowed("data/context/refresh.ts", `import { a } from "@/data/repositories/feeds";`);
allowed("data/repositories/items.ts", `import { db } from "@/data/db";`);
allowed("data/db/client.ts", `import { Pool } from "pg";`);
allowed("components/blocks/A.tsx", `import { markRead } from "@/actions";`);

for (const [file, code] of [
  [account, `import { a } from "@/data/repositories/items";`],
  [account, `import { a } from "../../../data/repositories/items";`],
  [account, `const a = () => import("@/data/repositories/items");`],
  [account, `const a = require("@/data/db");`],
  [account, `export { a } from "@/data/db";`],
  [account, `import { a } from "@/data/context/session";`],
  [account, `import type { A } from "@/data/db/items";`],
  ["actions.ts", `import { db } from "./data/db";`],
  ["lib/a.ts", `import { db } from "@/data/db/index.ts";`],
  [accountService, `import { db } from "@/data/db";`],
  [accountService, `import { a } from "@/data/web/fetchUrl";`],
  [accountService, `import { a } from "@/data/services/app/page";`],
  [accountService, `import { redirect } from "next/navigation";`],
  ["data/context/a.ts", `import { db } from "../db";`],
  ["data/context/a.ts", `import { a } from "../services/app/page";`],
  ["data/repositories/a.ts", `import { a } from "../context/session";`],
  ["data/repositories/a.ts", `import { Pool } from "pg";`],
  ["data/repositories/a.ts", `import { a } from "@/components/blocks/feed";`],
  ["data/helpers/a.ts", `export const a = 1;`],
]) {
  refused("layers", file, code);
}

const site = "one-service-per-call-site";
const markRead = `import { markRead as service } from "@/data/services/actions/markRead";`;
allowed("actions.ts", `${markRead} export const markRead = async () => service(1);`);
refused(site, "actions.ts", `${markRead} export const other = async () => service(1);`);
refused(site, "actions.ts", `${markRead} const helper = () => service(1);`);
refused(site, "actions.ts", `import { a } from "@/data/services/app/page"; export const page = () => a();`);
refused(site, account, `import { a } from "@/data/services/app/page";`);
refused(site, "components/blocks/A.tsx", `import { a } from "@/data/services/app/page";`);
refused(site, "data/services/app/nowhere/page.ts", `export const a = 1;`);

refused("no-sql", "data/repositories/a.ts", "export const a = `\n  SELECT * FROM items`;");
refused("no-sql", "data/repositories/a.ts", `export const a = (x) => x.query("select 1");`);
refused("no-sql", "actions.ts", `export const a = "DELETE FROM items";`);
allowed("data/db/a.ts", `export const a = (sql) => sql.query("SELECT 1");`);
allowed("components/blocks/A.tsx", `export const A = () => <p title="Select a feed">Select one</p>;`);
