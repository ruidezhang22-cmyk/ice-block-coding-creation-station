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

test("server renders the product routes", async () => {
  for (const pathname of ["/", "/login", "/camp", "/lesson", "/workshop", "/hardware", "/backpack", "/settings"]) {
    const response = await render(pathname);
    assert.equal(response.status, 200, pathname);
    assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);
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
