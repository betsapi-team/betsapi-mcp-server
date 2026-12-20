import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const packageJson = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
  engines: { node: string };
  scripts: { start: string; dev: string };
};

test("local start and dev scripts load the documented .env file", () => {
  assert.match(packageJson.scripts.start, /--env-file=\.env/);
  assert.match(packageJson.scripts.dev, /--env-file=\.env/);
  assert.equal(packageJson.engines.node, ">=20.6.0");
});
