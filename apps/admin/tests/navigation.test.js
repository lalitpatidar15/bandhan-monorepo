const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const sidebar = fs.readFileSync(path.join(__dirname, "../components/Sidebar.tsx"), "utf8");

test("every admin page is reachable from the navigation", () => {
  const pageType = sidebar.match(/export type AdminPage =([\s\S]*?);/)?.[1];
  const navigation = sidebar.match(/const sections:[\s\S]*?= \[([\s\S]*?)\n\];/)?.[1];

  assert.ok(pageType, "AdminPage type should be declared");
  assert.ok(navigation, "navigation sections should be declared");

  const pages = Array.from(pageType.matchAll(/'([^']+)'/g), (match) => match[1]);
  const navigationPages = new Set(
    Array.from(navigation.matchAll(/\bid: '([^']+)'/g), (match) => match[1]),
  );
  const missingPages = pages.filter((page) => !navigationPages.has(page));

  assert.deepEqual(missingPages, []);
});
