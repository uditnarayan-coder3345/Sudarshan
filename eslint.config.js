import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist"] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
      "@typescript-eslint/no-unused-vars": "off",
    },
  },
  {
    // Pre-existing `any` debt in offline/map/model modules: visible as warnings,
    // still an error for any file not listed here.
    files: [
      "src/components/CopilotChat.tsx",
      "src/components/DisasterImageAnalyzer.tsx",
      "src/components/EarlyAlerts.tsx",
      "src/components/EmergencySOS.tsx",
      "src/components/EmergencyServicesMap.tsx",
      "src/components/HeatmapOverview.tsx",
      "src/components/OfflineIndicator.tsx",
      "src/components/OfflineMapManager.tsx",
      "src/components/VolunteerHub.tsx",
      "src/hooks/useSaarthiPulse.ts",
      "src/pages/Emergency.tsx",
      "src/utils/api.ts",
      "src/utils/earlyAlertsLogic.ts",
      "src/utils/mlModels.ts",
      "src/utils/offlineStorage.ts",
      "src/utils/offlineTileLayer.ts",
      "src/utils/pushNotifications.ts",
    ],
    rules: {
      "@typescript-eslint/no-explicit-any": "warn",
    },
  },
);
