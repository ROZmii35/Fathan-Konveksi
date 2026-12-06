import security from "eslint-plugin-security";
import globals from "globals";
export default [
  security.configs.recommended,
  { languageOptions: { ecmaVersion: 2024, sourceType: "module", globals: { ...globals.node } } },
];
