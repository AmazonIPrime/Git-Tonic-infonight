import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import sonarjs from "eslint-plugin-sonarjs";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Mêmes familles de règles que SonarCloud (défi TPS) : on attrape les défauts avant le merge.
  sonarjs.configs.recommended,
  {
    // Analyse typée (comme SonarCloud) sur le code TypeScript de l'appli.
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  {
    // REGLES.md §7 : SonarCloud signale Math.random(), la règle sonarjs/pseudo-random le laisse passer.
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-properties": [
        "error",
        { object: "Math", property: "random", message: "Utiliser crypto.getRandomValues (REGLES.md §7)." },
      ],
    },
  },
  {
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
    },
  },
  globalIgnores([".next/**", "out/**", "build/**", "coverage/**", "next-env.d.ts"]),
]);

export default eslintConfig;
