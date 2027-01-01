import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import tseslint from "typescript-eslint";

export default defineConfig([
  ...nextVitals,
  tseslint.configs.strictTypeChecked,
  {
    languageOptions: { parserOptions: { projectService: true } },
    linterOptions: { reportUnusedDisableDirectives: "error" },
    rules: {
      // Small enough to read in one go, whoever writes it
      complexity: ["error", 18],
      "max-depth": ["error", 3],
      "max-lines": ["error", { max: 400, skipBlankLines: true, skipComments: true }],
      "max-params": ["error", 5],
      "max-nested-callbacks": ["error", 4],

      // Every kind of a union is handled, and a new one is a compile error.
      "@typescript-eslint/switch-exhaustiveness-check": "error",
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/no-unsafe-type-assertion": "error",

      // Shorthand arrow functions and numbers in templates are fine.
      "@typescript-eslint/no-confusing-void-expression": "off",
      "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
    },
  },
  {
    // The browser gets data as props and changes it through actions.ts.
    files: ["components/**", "lib/**"],
    rules: {
      "no-restricted-imports": ["error", { patterns: ["@/server/*", "**/server/*", "pg"] }],
    },
  },
  {
    // Without an id, only functions that check who is signed in can be called.
    files: ["app/**", "actions.ts"],
    rules: {
      "no-restricted-imports": ["error", {
        paths: [{ name: "@/server/auth", importNames: ["requireUser", "signedIn", "adminOnly"] }],
        patterns: ["@/server/db", "@/server/access", "**/../server/*", "./server/*", "pg"],
      }],
    },
  },
  {
    files: ["**/*.test.ts"],
    rules: {
      "@typescript-eslint/no-non-null-assertion": "off",
      "@typescript-eslint/no-unsafe-type-assertion": "off",
      "@typescript-eslint/require-await": "off",
      "@typescript-eslint/no-floating-promises": "off", // node:test
    },
  },
  { files: ["**/*.{js,mjs}"], extends: [tseslint.configs.disableTypeChecked] },
  globalIgnores([".next/**", "next-env.d.ts"]),
]);
