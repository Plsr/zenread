// ESLint rules for the data layer, described in AGENTS.md.
import { existsSync, readdirSync, readFileSync } from "node:fs";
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
  services: "Move shared logic to a repository, or to data/context if it needs several.",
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

// Files that may call a service, besides actions.ts
const isCallSite = (file) =>
  /^app\/(.+\/)?(page|layout|route)$/.test(file) || file === "instrumentation";

// The pages, layouts and routes, and actions.ts, that import a service. Reads them
// every time, so that an editor sees changes; there are few of them.
const callersOf = (service, cwd) => {
  const app = path.join(cwd, "app");
  const files = [
    ...(existsSync(app) ? readdirSync(app, { recursive: true }) : []).map((file) =>
      path.join("app", file)
    ),
    "actions.ts",
    "instrumentation.ts",
  ].filter((file) => {
    const name = file.replaceAll(path.sep, "/").replace(/\.[jt]sx?$/, "");
    return name !== file && (name === "actions" || isCallSite(name));
  });
  const name = service.slice("data/".length);
  return files.filter(
    (file) =>
      existsSync(path.join(cwd, file)) &&
      [`${name}"`, `${name}'`, `${name}.ts"`].some((end) =>
        readFileSync(path.join(cwd, file), "utf8").includes(`data/${end}`)
      )
  );
};

// A change to a service must affect one page, layout, route or action only. The
// service of the action markRead is data/services/actions/markRead.service.ts.
const oneServicePerCallSite = {
  meta: { type: "problem", schema: [] },
  create(context) {
    const file = currentFile(context);
    const { sourceCode } = context;

    if (layerOf(file) === "services") {
      if (!file.endsWith(SUFFIXES.services)) return {}; // the rule above reports it
      return {
        Program(node) {
          const callers = callersOf(file, context.cwd);
          if (callers.length === 1) return;
          context.report({
            node,
            message: callers.length
              ? `Each service has one call site, but this one has ${callers.length}: ${callers.join(", ")}. Give each its own and move shared logic to data/context.`
              : "No page, layout, route or action uses this service.",
          });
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

    let own; // the service this page uses

    return onImport((node, source) => {
      const target = resolve(context, source);
      if (!target || layerOf(target) !== "services" || isTypeOnly(node)) return;
      const action = target.match(/^data\/services\/actions\/([^/]+)\.service$/)?.[1];

      if (file !== "actions") {
        const message = !isCallSite(file)
          ? "Only pages, layouts, routes and actions call services. Pass the data in as props."
          : action
            ? `This service belongs to the action ${action}.`
            : own && own !== target
              ? `This already uses ${own}. Gather everything it needs in that one service.`
              : "";
        if (message) context.report({ loc: node.loc, message });
        own ??= target;
        return;
      }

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
            message: `Only the action ${action ?? "of the same name"} may use ${target}. Move shared logic to a repository, or to data/context if it needs several.`,
          });
        }
      }
    });
  },
};

// Result is in lib/types.ts. The compiler checks what is returned against the
// annotation, so this only has to insist on the annotation.
const servicesReturnResults = {
  meta: { type: "problem", schema: [] },
  create(context) {
    const file = currentFile(context);
    if (layerOf(file) !== "services" || !file.endsWith(SUFFIXES.services)) return {};

    let count = 0;
    let importsResult = false;

    const checkFunction = (node) => {
      if (++count > 1) {
        context.report({ node, message: "A service file exports one function." });
      }
      const promise = node?.returnType?.typeAnnotation;
      const result = promise?.typeArguments?.params[0];
      if (promise?.typeName?.name !== "Promise" || result?.typeName?.name !== "Result") {
        context.report({
          node,
          message:
            "Services return data or an error: annotate this function with Promise<Result<Data, Errors>>.",
        });
      } else if (!importsResult) {
        context.report({ node: result, message: "Import Result from @/lib/types." });
      }
    };

    return {
      Program({ body }) {
        importsResult = body.some(
          (node) =>
            node.type === "ImportDeclaration" &&
            resolve(context, node.source.value) === "lib/types" &&
            node.specifiers.some(
              ({ imported, local }) => imported?.name === "Result" && local.name === "Result"
            )
        );
      },
      ExportNamedDeclaration(node) {
        const { declaration } = node;
        if (isTypeOnly(node) || /^TS(TypeAlias|Interface)/.test(declaration?.type)) return;
        if (declaration?.type === "VariableDeclaration") {
          for (const { init, id } of declaration.declarations) checkFunction(init ?? id);
        } else {
          checkFunction(declaration ?? node);
        }
      },
      ExportDefaultDeclaration: checkFunction,
      ExportAllDeclaration: checkFunction,
    };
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
    "services-return-results": servicesReturnResults,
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
    "zenread/services-return-results": "error",
    "zenread/no-sql": "error",
  },
};

export default dataLayers;
