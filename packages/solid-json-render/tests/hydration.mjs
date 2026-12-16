import assert from "node:assert/strict";
import solid from "@solidjs/vite-plugin";
import { chromium } from "playwright";
import { createServer } from "vite";

// Vitest's client transform is intentionally non-hydratable. Compile the
// package's public `solid` export twice, as an SSR consumer would.
const entry = "/tests/hydration.tsx";
const server = await createServer({
  configFile: false,
  appType: "custom",
  optimizeDeps: {
    entries: ["tests/hydration.tsx", "../solid/lib-solid/index.js"],
    include: ["@json-render/core/store-utils"],
  },
  server: { host: "127.0.0.1", port: 0, hmr: false },
  plugins: [solid({ ssr: true, dev: false })],
  ssr: {
    noExternal: [
      "@elmethis/solid-json-render",
      "@elmethis/solid",
      "@elmethis/core",
      "@46ki75/ikuma-theme",
    ],
  },
});
let browser;
try {
  // Vite initializes the CSS modules used by the block registry on listen.
  await server.listen();
  const fixture = await server.ssrLoadModule(entry);
  const html = fixture.html();
  assert.match(html, /<button[^>]*>.*Start/);
  server.middlewares.use("/probe", (_, response) => {
    response.setHeader("Content-Type", "text/html");
    response.end(html);
  });
  browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (["warning", "error"].includes(message.type()))
      errors.push(message.text());
  });
  const response = await page.goto(`${server.resolvedUrls.local[0]}probe`);
  assert.equal(response?.status(), 200);
  const button = page.getByRole("button");
  const original = await button.elementHandle();
  const heading = await page
    .getByRole("heading", { name: "Checklist" })
    .elementHandle();
  assert.equal(await page.locator("p").count(), 0);
  assert.equal(await button.textContent(), "Start");
  await page.evaluate(async (path) => {
    const { resume } = await import(path);
    resume();
  }, entry);
  assert.equal(
    await original.evaluate((el) => el === document.querySelector("button")),
    true,
  );
  assert.equal(await button.textContent(), "Ready");
  await button.click();
  assert.equal(await button.textContent(), "Started 1");
  await page.getByText("Review", { exact: true }).click();
  assert.equal(await page.locator("p").textContent(), "Reviewed");
  assert.equal(
    await heading.evaluate((el) => el === document.querySelector("h2")),
    true,
  );
  assert.deepEqual(errors, []);
  console.log(
    "Hydration preserved the SSR nodes and activated custom actions and block bindings.",
  );
} finally {
  await browser?.close();
  await server.close();
}
