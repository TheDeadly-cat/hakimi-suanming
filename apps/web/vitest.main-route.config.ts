import { defineConfig, type UserConfig } from "vitest/config";
import baseConfig from "./vitest.config.ts";

// Keep this focused command's explicit protected-source boundary. Ordinary
// build/CI authorization is separate; this entry still runs reading-flow suites.
const protectedSource = /(?:^|\/)local-user-data-cleanup(?:\.ts)?(?:[?#].*)?$/u;
function assertAllowed(id: string) {
  const normalized = decodeURI(id).replaceAll("\\", "/").toLowerCase();
  if (protectedSource.test(normalized)) throw new Error("MAIN_ROUTE_PROTECTED_SOURCE_LOAD_DENIED");
}
const base = baseConfig as UserConfig;
export default defineConfig({
  ...base,
  plugins: [{ name: "main-route-protected-source-boundary", enforce: "pre",
    resolveId(id) { assertAllowed(id); return null; },
    load(id) { assertAllowed(id); return null; }
  }, ...(base.plugins ?? [])],
  test: {
    ...base.test,
    projects: undefined,
    include: [
      "apps/web/src/lib/main-route-reading.test.ts",
      "apps/web/src/lib/main-route-reading-report.test.ts",
      "apps/web/src/lib/main-route-reading-backup.integration.test.ts",
      "apps/web/src/components/local-main-route-save.test.tsx",
      "apps/web/src/components/reading-saved-main-route.test.tsx",
      "apps/web/src/lib/candidate-main-route.test.ts",
      "apps/web/src/components/candidate-main-route-panel.test.tsx",
      "apps/web/src/lib/reading-navigation-context.test.ts",
      "apps/web/src/lib/local-reading-timeline.test.ts",
      "apps/web/src/components/reading-main-route-card.test.tsx",
      "apps/web/src/components/reading-main-route-workbench.test.tsx",
      "apps/web/src/components/reading-explanation-workbench.test.tsx",
      "apps/web/src/components/chart-reading-workbench.test.tsx",
      "apps/web/src/components/local-reading-container.test.tsx",
      "apps/web/src/components/local-scoped-reading-save.test.tsx",
      "apps/web/src/components/reading-saved-record.test.tsx",
      "apps/web/src/components/reading-saved-record-export.test.tsx",
      "apps/web/src/components/reading-saved-scope.test.tsx",
      "apps/web/src/lib/scoped-reading-backup.integration.test.ts",
      "apps/web/src/pages/dashboard-page.test.tsx",
      "apps/web/src/pages/reading-reports-page.test.tsx",
      "apps/web/src/pages/person-profile-page.test.tsx"
    ]
  }
});
