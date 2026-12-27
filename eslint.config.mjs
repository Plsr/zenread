import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import dataLayers from "./lint/dataLayers.mjs";

export default defineConfig([
  ...nextVitals,
  dataLayers,
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts"]),
]);
