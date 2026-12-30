import assert from "node:assert/strict";

const origin = new URL(process.argv[2]);
assert.ok(origin.protocol === "https:" ||
  (origin.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname)),
  "请使用 HTTPS 或本机测试地址");

async function probe(path, type) {
  const response = await fetch(new URL(path, origin), {
    redirect: "error",
    signal: AbortSignal.timeout(10000),
    cache: "no-store",
  });
  assert.equal(response.status, 200, path);
  assert.ok(response.headers.get("content-type")?.startsWith(type), path);
  return response;
}

const health = await probe("/healthz", "application/json");
assert.deepEqual(await health.json(), { service: "iceblock", status: "ok", release: "teaching-13" });
for (const path of ["/", "/login", "/camp", "/workshop", "/gallery", "/backpack", "/settings"]) {
  const page = await probe(path, "text/html");
  assert.match(await page.text(), /创想大陆｜冰块编程·创想站/, path);
}
for (const [path, type] of [["/map-world-v2.webp", "image/webp"], ["/blockly/sprites.png", "image/png"], ["/og.jpg", "image/jpeg"]]) {
  const image = await probe(path, type);
  assert.ok((await image.arrayBuffer()).byteLength > 0, path);
}
console.log("通过版本、七条页面路由和三项图片资源检查");
