import assert from "node:assert/strict";
import test from "node:test";

async function render(pathname = "/") {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);
  return worker.fetch(new Request(`http://localhost${pathname}`, { headers: { accept: "text/html" } }), {
    ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) },
  }, { waitUntil() {}, passThroughOnException() {} });
}

function checkHeaders(response) {
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
  assert.match(response.headers.get("permissions-policy"), /camera=\(\)/);
  assert.match(response.headers.get("content-security-policy"), /object-src 'none'/);
}

test("image optimization also protects error responses", async () => {
  const response = await render("/_vinext/image");
  assert.equal(response.status, 400);
  checkHeaders(response);
});

test("server renders the product routes", async () => {
  for (const pathname of ["/", "/login", "/camp", "/lesson", "/workshop", "/hardware", "/backpack", "/gallery", "/settings"]) {
    const response = await render(pathname);
    assert.equal(response.status, 200, pathname);
    assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);
    checkHeaders(response);
    const html = await response.text();
    assert.match(html, /创想大陆｜冰块编程·创想站/);
  }
});

test("closed-loop pages expose their primary actions", async () => {
  const lesson = await (await render("/lesson")).text();
  const workshop = await (await render("/workshop")).text();
  const backpack = await (await render("/backpack")).text();
  const hardware = await (await render("/hardware")).text();
  assert.match(lesson, /自动小夜灯/);
  assert.match(workshop, /正在读取任务进度/);
  assert.match(hardware, /正在读取任务进度/);
  assert.match(backpack, /我的成长背包/);
});

test("release probe is uncached and carries security headers", async () => {
  const response = await render("/healthz");
  checkHeaders(response);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), { service: "iceblock", status: "ok", release: "teaching-13" });
});
