// The bridges' tests in real browsers, Chromium, Firefox and WebKit, by Vitest's browser mode over Playwright:
// `bun run test:browsers`. The tests are those `bun test` runs on happy-dom, unchanged: `bun:test` is Vitest
// (`bun-test.ts`), and happy-dom's registrator is one that registers nothing (`happy-dom.ts`). The test of the quiz
// of `examples/recipes` runs here too, since its page must hear before the browser paints. An example's test of what
// only a real browser shows is a `main.test_browser.ts`, which `bun test` does not take. On the owner's Windows machine
// Playwright's Firefox does not start ("side-by-side configuration is incorrect"): there Firefox is left to the CI.
import { playwright } from "@vitest/browser-playwright"
import { fileURLToPath } from "node:url"
import { defineConfig } from "vitest/config"

const path = (relative: string) => fileURLToPath(new URL(`../../${relative}`, import.meta.url))

export default defineConfig({
  root: path(""),
  resolve: {
    alias: [
      { find: /^bun:test$/, replacement: path("tools/browser/bun-test.ts") },
      { find: /^@happy-dom\/global-registrator$/, replacement: path("tools/browser/happy-dom.ts") },
      { find: /^@fgaudo\/effect-tea$/, replacement: path("src/index.ts") },
      { find: /^@fgaudo\/effect-tea\/testing$/, replacement: path("src/testing/index.ts") },
      { find: /^@fgaudo\/effect-tea\/recorder$/, replacement: path("src/recorder/index.ts") },
      { find: /^@fgaudo\/effect-tea\/snabbdom$/, replacement: path("bridges/snabbdom.ts") },
      { find: /^@fgaudo\/effect-tea\/snabbdom\/testing$/, replacement: path("bridges/snabbdom-testing.ts") },
      { find: /^@fgaudo\/effect-tea\/react$/, replacement: path("bridges/react.ts") }
    ]
  },
  test: {
    include: [
      "bridges/example.test.ts",
      "bridges/snabbdom.test.ts",
      "bridges/react.test.ts",
      "bridges/react-scheduler.test.ts",
      "bridges/browser.test.ts",
      "bridges/fast-refresh.test.ts",
      "examples/recipes/quiz.test.tsx",
      "examples/timer/main.test_browser.ts"
    ],
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: "chromium" }, { browser: "firefox" }, { browser: "webkit" }]
    }
  }
})
