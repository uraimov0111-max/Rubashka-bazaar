import tseslint from "typescript-eslint";
export default [
  { ignores: ["dist/**", ".local/**", ".npm-cache/**", "node_modules/**"] },
  {
    files: ["**/*.{js,cjs,mjs,ts}"],
    rules: {
      "no-debugger": "error",
      "no-dupe-keys": "error",
      "no-unreachable": "error",
      "no-constant-condition": "error",
    },
  },
  {
    files: ["**/*.ts"],
    languageOptions: { parser: tseslint.parser },
    plugins: { "@typescript-eslint": tseslint.plugin },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/ban-ts-comment": "error",
    },
  },
];
