export function testReporters(
  defaults: string[],
  layer: "unit" | "ssr" | "browser",
) {
  if (!process.env.CI) return defaults;

  const options = {
    outputFile: `test-results/${layer}.junit.xml`,
    includeConsoleOutput: false,
  };
  const junit: ["junit", typeof options] = ["junit", options];
  return [...defaults, junit];
}
