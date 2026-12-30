import { defineConfig, globalIgnores } from "eslint/config"
import expoConfig from "eslint-config-expo/flat.js"

export default defineConfig([
  ...expoConfig,
  {
    rules: {
      "react-hooks/refs": "warn",
      "react-hooks/set-state-in-effect": "warn",
    },
  },
  globalIgnores([
    "android/**",
    "ios/**",
    ".expo/**",
    "dist/**",
    "node_modules/**",
  ]),
])
