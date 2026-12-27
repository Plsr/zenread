// ESLint rules for the data layer, described in AGENTS.md.
import { existsSync } from "node:fs";
import path from "node:path";

// Which layers each one may import. "presentation" is everything outside data/
// and lib/; one-service-per-call-site says which service it may use.
const MAY_IMPORT = {
  presentation: ["services"],
  services: ["context", "repositories", "feeds"],
  context: ["context", "repositories", "feeds"],
  repositories: ["repositories", "db", "web", "feeds"],
  db: ["db"],
  web: ["web", "feeds"],
  feeds: ["feeds"],
  types: ["feeds"],
  lib: [], // the rest of lib/, which everyone may import
};

// What file names in data/ end with
const SUFFIXES = { services: ".service", repositories: ".repo" };

const HINTS = {
  services: "Move shared logic to data/context.",
  context: "Only services and other contexts may use it.",
  repositories: "Only services and data/context may use them.",
  db: "Only repositories may use it.",
  web: "Only repositories may use it.",
  feeds: "Go through a service.",
};

// Packages that belong to some layers only
const PACKAGES = [
  { name: /^pg(\/|$)/, layers: ["db"] },
  { name: /^(better-auth|nodemailer)(\/|$)/, layers: ["repositories"] },
  { name: /^next\/(cache|navigation)$/, layers: ["presentation"] },
];

const SQL =
  /^\s*(SELECT|INSERT INTO|UPDATE|DELETE FROM|WITH|LOCK TABLE|CREATE|ALTER|DROP|TRUNCATE)\s/;

// From the project's root, without extension: "data/services/actions/markRead"
const relative = (context, file) =>
  path
    .relative(context.cwd, file)
    .replaceAll(path.sep, "/")
    .replace(/(\/index)?\.[cm]?[jt]sx?$/, "");

const currentFile = (context) => relative(context, context.filename);

// The imported file in the same form, or null for a package.
const resolve = (context, source) => {
  const file = source.startsWith("@/")
    ? path.join(context.cwd, source.slice(2))
    : /^\.{1,2}(\/|$)/.test(source)
      ? path.resolve(path.dirname(context.filename), source)
      : null;
  return file && relative(context, file);
};

const layerOf = (file) => {
  const [root, folder] = file.split("/");
  if (root === "lib") {
    return ["db", "web", "feeds", "types"].includes(folder) ? folder : "lib";
  }
  return root === "data" ? `${folder}` : "presentation";
};

// Only these three belong in data/.
const isDataFolder = (folder) => ["services", "context", "repositories"].includes(folder);

const serviceFile = (site) => `data/services/${site}${SUFFIXES.services}`;
const callSite = (service) => service.slice("data/services/".length, -SUFFIXES.services.length);

const isTypeOnly = (node) =>
  node.importKind === "type" ||
  node.exportKind === "type" ||
  (node.specifiers?.length > 0 &&
    node.specifiers.every(
      ({ importKind, exportKind }) => importKind === "type" || exportKind === "type"
    ));

// Calls back for every way to import a module.
const onImport = (check) => {
  const visit = (node) => {
    const { source } = node;
    const value =
      source?.type === "TemplateLiteral" ? source.quasis[0].value.cooked : source?.value;
    if (typeof value === "string") check(node, value);
  };
  return {
    ImportDeclaration: visit,
    ExportNamedDeclaration: visit,
    ExportAllDeclaration: visit,
    ImportExpression: visit,
    "CallExpression[callee.name='require'][arguments.length=1]": (node) =>
      visit({ type: node.type, loc: node.loc, range: node.range, source: node.arguments[0] }),
  };
};

const layers = {
  meta: { type: "problem", schema: [] },
  create(context) {
    const file = currentFile(context);
    const from = layerOf(file);
    const inData = file.startsWith("data/");
    const allowed = inData && !isDataFolder(from) ? undefined : MAY_IMPORT[from];
    const suffix = inData ? SUFFIXES[from] : undefined;

    return {
      Program(node) {
        if (!allowed) {
          context.report({
            node,
            message: "data/ holds only services, context and repositories. Put helpers in lib/.",
          });
        } else if (suffix && !file.endsWith(suffix)) {
          context.report({ node, message: `Files in data/${from} are named *${suffix}.ts.` });
        }
      },
      ...onImport((node, source) => {
        if (!allowed) return;
        const target = resolve(context, source);

        if (target === null) {
          const rule = PACKAGES.find(({ name }) => name.test(source));
          if (rule && !rule.layers.includes(from)) {
            context.report({
              loc: node.loc,
              message: `"${source}" may only be used in: ${rule.layers.join(", ")}.`,
            });
          }
          return;
        }

        const to = layerOf(target);
        if (to === "types" || to === "lib") return;
        // Types do not run. Outside the presentation layer they may come from anywhere.
        if (isTypeOnly(node) && from !== "presentation" && to !== "presentation") return;
        if (to === "presentation") {
          if (from === "presentation") return;
          context.report({
            loc: node.loc,
            message: "data/ and lib/ must not depend on pages, components or actions.",
          });
          return;
        }
        if (!allowed.includes(to)) {
          context.report({
            loc: node.loc,
            message: isTypeOnly(node)
              ? "Take types from lib/types."
              : `${from} must not import from ${target}. ${HINTS[to] ?? ""}`.trim(),
          });
        }
      }),
    };
  },
};

// The service of app/x/page.tsx is data/services/app/x/page.service.ts, and that of
// the action markRead is data/services/actions/markRead.service.ts. As every call site has
// its own path, no two can share a service.
const oneServicePerCallSite = {
  meta: { type: "problem", schema: [] },
  create(context) {
    const file = currentFile(context);
    const { sourceCode } = context;

    if (layerOf(file) === "services") {
      return {
        Program(node) {
          // The rule above reports a wrong name.
          if (!file.endsWith(SUFFIXES.services)) return;
          const site = callSite(file);
          const isAction = /^actions\/[^/]+$/.test(site);
          const exists = [".ts", ".tsx"].some((extension) =>
            existsSync(path.join(context.cwd, site + extension))
          );
          if (!isAction && !exists) {
            context.report({ node, message: `This service has no call site: there is no ${site}.` });
          }
        },
      };
    }
    if (layerOf(file) !== "presentation") return {};

    // The exported function around a node
    const actionAround = (node) => {
      while (node.parent && node.parent.type !== "Program") node = node.parent;
      const { declaration } = node;
      return declaration?.id?.name ?? declaration?.declarations?.[0].id.name;
    };

    return onImport((node, source) => {
      const target = resolve(context, source);
      if (!target || layerOf(target) !== "services" || isTypeOnly(node)) return;
      if (file !== "actions") {
        if (target !== serviceFile(file)) {
          context.report({
            loc: node.loc,
            message: /^(app\/|instrumentation$)/.test(file)
              ? `Each call site has its own service, here ${serviceFile(file)}. Move shared logic to data/context.`
              : "Only pages, layouts, routes and actions call services. Pass the data in as props.",
          });
        }
        return;
      }

      const action = callSite(target).match(/^actions\/([^/]+)$/)?.[1];
      const uses =
        node.type === "ImportDeclaration"
          ? sourceCode
              .getDeclaredVariables(node)
              .flatMap(({ references }) => references.map(({ identifier }) => identifier))
          : [node];
      for (const use of uses) {
        if (!action || actionAround(use) !== action) {
          context.report({
            loc: use.loc,
            message: `Only the action ${action ?? "of the same name"} may use ${target}. Move shared logic to data/context.`,
          });
        }
      }
    });
  },
};

const noSql = {
  meta: { type: "problem", schema: [] },
  create(context) {
    const layer = layerOf(currentFile(context));
    if (layer === "db") return {};

    const message = "SQL belongs in lib/db. Add an operation there and call it from a repository.";
    return {
      Literal(node) {
        if (typeof node.value === "string" && SQL.test(node.value)) {
          context.report({ node, message });
        }
      },
      TemplateLiteral(node) {
        if (SQL.test(node.quasis[0].value.raw)) context.report({ node, message });
      },
      "CallExpression[callee.property.name='query']"(node) {
        if (isDataFolder(layer)) context.report({ node, message });
      },
    };
  },
};

const plugin = {
  rules: {
    layers,
    "one-service-per-call-site": oneServicePerCallSite,
    "no-sql": noSql,
  },
};

const dataLayers = {
  name: "zenread/data-layers",
  files: ["**/*.{ts,tsx,js,jsx,mjs,cjs}"],
  // Tests may reach into anything.
  ignores: ["**/*.test.*"],
  plugins: { zenread: plugin },
  rules: {
    "zenread/layers": "error",
    "zenread/one-service-per-call-site": "error",
    "zenread/no-sql": "error",
  },
};

export default dataLayers;
