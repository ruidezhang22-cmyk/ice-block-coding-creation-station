import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { chromium, firefox, webkit } from "playwright-core";

import { JOURNEY_STORAGE_KEY, workspaceKey } from "../app/features/journey/journey-state.ts";

const port = process.env.TEST_PORT || "5197";
const origin = "http://127.0.0.1:" + port;
const server = spawn("node_modules/.bin/vinext", ["start", "--port", port, "--hostname", "127.0.0.1"], { stdio: "inherit" });
const errors = [];
let browser;

function monitor(tab) {
  tab.on("pageerror", error => errors.push(error.message));
  tab.on("request", request => {
    if (request.url().includes("blockly-demo.appspot.com")) errors.push(request.url());
  });
  tab.on("response", response => {
    if (["script", "image", "stylesheet"].includes(response.request().resourceType()) && response.status() >= 400) {
      errors.push(response.status() + " " + response.url());
    }
  });
}

async function visit(page, route) {
  const response = await page.goto(origin + route);
  assert.equal(response.status(), 200);
  await page.waitForLoadState("load");
  assert.equal(await page.title(), "创想大陆｜冰块编程·创想站", route);
}

async function enter(page, name) {
  await page.locator(".nickname-field input").fill(name);
  await page.locator(".enter-adventure").click();
  await page.waitForURL("**/camp");
  await page.getByText(name + "！", { exact: true }).first().waitFor();
}

async function edit(page, from, to) {
  const number = page.locator(".blocklyBlockCanvas .blocklyText").filter({ hasText: new RegExp("^" + from + "$") }).first();
  await number.click();
  await page.locator(".blocklyHtmlInput").fill(String(to));
  await page.keyboard.press("Enter");
  await page.waitForTimeout(150);
}

async function openWorkshop(page, query = "", answer = 1) {
  await visit(page, "/lesson" + query);
  await page.locator(".scene-hotspot").first().waitFor();
  for (const clue of await page.locator(".scene-hotspot").all()) await clue.click({ force: true });
  await page.locator(".problem-picker button").nth(answer).click();
  for (let step = 0; step < 3; step++) await page.locator(".lesson-steps-card .chunky-button").click();
  await page.locator(".blocklyMainBackground").waitFor();
}

try {
  for (let i = 0; i < 60; i++) {
    if (server.exitCode !== null) throw new Error("生产服务启动失败");
    if (await fetch(origin).then(r => r.ok).catch(() => false)) break;
    await delay(200);
  }
  const engine = process.env.TEST_ENGINE || "chromium";
  const browserType = { chromium, firefox, webkit }[engine];
  browser = await browserType.launch(engine === "chromium" ? { channel: process.env.BROWSER_CHANNEL || "chrome" } : {});
  const context = await browser.newContext({ viewport: { width: 1360, height: 860 }, reducedMotion: "reduce" });
  context.setDefaultTimeout(6500);
  context.on("page", monitor);
  const page = await context.newPage();
  await visit(page, "/login");
  await enter(page, "同学甲");
  await visit(page, "/");
  const map = page.locator(".map-canvas");
  await page.getByRole("button", { name: "收藏任务", exact: true }).waitFor();
  await page.waitForFunction(() => {
    const viewport = document.querySelector(".map-viewport");
    return viewport.scrollTop > 0;
  });
  const anchor = { x: 630, y: 400 };
  const before = await map.boundingBox();
  await page.mouse.move(anchor.x, anchor.y);
  await page.mouse.wheel(0, -120);
  await page.waitForFunction(width => document.querySelector(".map-canvas").getBoundingClientRect().width > width + 10, before.width);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const after = await map.boundingBox();
  for (const axis of ["x", "y"]) {
    const expected = after[axis] + (anchor[axis] - before[axis]) * after.width / before.width;
    assert.ok(Math.abs(expected - anchor[axis]) < 2, "滚轮缩放保持鼠标锚点 " + axis);
  }
  const backpack = await context.newPage();
  await visit(backpack, "/backpack");
  await backpack.getByText("六维成长档案").waitFor();
  await page.getByRole("button", { name: "收藏任务", exact: true }).click();
  await backpack.locator(".student-list a").first().waitFor();
  await backpack.close();
  await visit(page, "/backpack");
  await page.locator(".student-list a").first().waitFor();
  await openWorkshop(page);
  const run = page.locator(".run-button");
  const next = page.locator(".runtime-controls [title=前进一步]");
  const feedback = page.locator(".prediction-result");
  const lamp = page.locator(".night-room .device-state");
  const slider = page.locator("#distance-simulator");
  const boundary = page.locator('.observation-case[data-value="29"]');
  await boundary.click();
  assert.equal(await boundary.getAttribute("data-pass"), "false");
  assert.equal(await slider.inputValue(), "29");
  assert.doesNotMatch(await page.locator(".distance-presets").innerText(), /✓/);
  for (const speed of ["0.5", "2", "1"]) {
    const option = page.locator(`.observation-speed [data-speed="${speed}"]`);
    await option.click();
    assert.equal(await option.getAttribute("aria-pressed"), "true");
  }
  await page.reload();
  await page.locator(".blocklyMainBackground").waitFor();
  await run.click();
  await page.locator(".predict-on").click();
  await lamp.getByText("关灯", { exact: true }).waitFor();
  await page.locator(".run-message b").filter({ hasText: "等待 1 秒" }).waitFor();
  await slider.press("Home");
  await lamp.filter({ hasText: "亮灯 80%" }).waitFor();
  assert.match(await run.innerText(), /暂停/);
  assert.match(await feedback.innerText(), /还没通过全部检查/);
  assert.doesNotMatch(await page.locator(".distance-presets").innerText(), /✓/);
  await page.locator(".runtime-controls [title=复位]").click();
  await lamp.filter({ hasText: "等待运行" }).waitFor();
  const old = await context.newPage();
  await visit(old, "/workshop");
  await old.locator(".blocklyMainBackground").waitFor();
  await edit(page, 20, 30);
  await old.getByRole("dialog", { name: "画布暂停保存" }).waitFor();
  await old.keyboard.press("Escape");
  await old.getByText("画布暂停保存 · 备份与恢复").click();
  await old.getByRole("dialog", { name: "画布暂停保存" }).waitFor();
  await old.close();
  await page.locator(".practice-next").click();
  const brightness = page.locator(".blocklyBlockCanvas .blocklyText").filter({ hasText: /^80$/ }).first();
  await brightness.click({ button: "right" });
  await page.getByText("禁用块", { exact: true }).click({ timeout: 4000 });
  await page.locator(".run-button:disabled").waitFor({ timeout: 4000 });
  await brightness.click({ button: "right" });
  await page.getByText("启用块", { exact: true }).click();
  await page.locator(".run-button:enabled").waitFor();
  await page.reload();
  await page.locator(".blocklyBlockCanvas").getByText("30", { exact: true }).first().waitFor();
  await page.getByText(/递进练习 · 第 2 关/).waitFor();
  await visit(page, "/backpack");
  await page.getByText("六维成长档案").waitFor();
  assert.doesNotMatch(await page.locator("body").innerText(), /1 个程序验证通过/);
  await visit(page, "/workshop");
  async function complete(query) {
    if (!query) {
      await page.locator(".distance-presets button").first().click();
      await next.click();
      await page.locator(".predict-off").click();
      await page.locator(".runtime-controls [title=后退一步]").click();
      await next.click();
      await page.locator(".predict-on").click();
      await next.click();
      await next.click();
      await page.locator(".run-message b").filter({ hasText: "测到距离 15" }).waitFor();
      await slider.press("End");
      await page.locator(".observation-live").filter({ hasText: "100 厘米" }).waitFor();
      assert.match(await page.locator(".observation-locked").innerText(), /15 厘米/);
      await next.click();
      await next.click();
      await lamp.filter({ hasText: "亮灯 80%" }).waitFor();
      assert.match(await feedback.innerText(), /15 厘米/);
      assert.doesNotMatch(await page.locator(".distance-presets button").last().innerText(), /✓/);
      await page.locator(".runtime-controls [title=后退一步]").click();
      assert.equal(await lamp.innerText(), "等待运行");
      assert.equal(await feedback.count(), 0);
      await next.click();
      await next.click();
      await run.click();
      await run.click();
      const pausedTime = await page.locator(".observation-countdown").innerText();
      await page.waitForTimeout(1100);
      assert.equal(await page.locator(".observation-countdown").innerText(), pausedTime);
      assert.match(await page.locator(".run-message b").innerText(), /等待 1 秒/);
      await run.click();
      await page.waitForTimeout(180);
      assert.match(await page.locator(".run-message b").innerText(), /等待 1 秒/);
      await lamp.filter({ hasText: "关灯" }).waitFor();
      assert.match(await feedback.innerText(), /100 厘米/);
      assert.doesNotMatch(await feedback.innerText(), /猜错|猜对|不确定/);
      await page.locator(".workshop-complete-cta").waitFor();
    } else for (const choice of ["on", "off"]) {
      await page.locator(".distance-presets button").nth(choice === "on" ? 0 : 1).click();
      await page.locator(".run-button").click();
      await page.locator(".predict-" + choice).click();
      await page.locator(".prediction-result").filter({ hasText: "检查通过" }).waitFor();
      const on = choice === "on";
      const device = page.locator(".device-scene");
      if (query.includes("alarm")) {
        assert.equal(await device.locator("time").innerText(), on ? "6:30" : "6:29");
        assert.equal(await device.locator("strong").innerText(), on ? "响铃" : "静音");
      } else {
        assert.equal(await device.locator("strong").innerText(), on ? "高速转动" : "低速转动");
      }
    }
    if (!query) {
      await visit(page, "/backpack");
      const keys = await page.evaluate(([journey, draft]) => ({
        journey: Object.keys(localStorage).find(key => key.endsWith(journey)),
        draft: Object.keys(localStorage).find(key => key.endsWith(draft)),
      }), [JOURNEY_STORAGE_KEY, workspaceKey("nightlight")]);
      const saved = await page.evaluate(keys => ({
        journey: localStorage.getItem(keys.journey), draft: localStorage.getItem(keys.draft),
      }), keys);
      assert.ok(JSON.parse(saved.journey).nightlight.farTestPassed);
      for (const damaged of ["{}", '{"workspace":{}}']) {
        await page.evaluate(([key, value]) => localStorage.setItem(key, value), [keys.draft, damaged]);
        await visit(page, "/workshop");
        await page.getByText("备份原始草稿").waitFor();
        assert.equal(await page.evaluate(key => localStorage.getItem(key), keys.journey), saved.journey);
        assert.equal(await page.evaluate(key => localStorage.getItem(key), keys.draft), damaged);
        await visit(page, "/backpack");
      }
      const disabled = JSON.parse(saved.draft);
      disabled.workspace.blocks.blocks[0].disabledReasons = ["MANUALLY_DISABLED"];
      await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [keys.draft, disabled]);
      await visit(page, "/lesson");
      await page.locator(".reflection-choices button").first().click();
      await page.getByText(/返回工坊核对/).waitFor();
      await page.evaluate(([key, value]) => localStorage.setItem(key, value), [keys.draft, saved.draft]);
    }
    await visit(page, "/lesson" + query);
    await page.locator(".reflection-choices button").first().click();
    await page.locator(".online-choice").click();
    await page.getByText("给家长的学习报告").waitFor();
  }
  await complete("");
  for (const [query, answer, from, to] of [["?course=alarm", 2, 19, 29], ["?course=fan", 0, 30, 25]]) {
    await openWorkshop(page, query, answer);
    await edit(page, from, to);
    for (const value of [to, to + 1]) {
      await page.locator(`.observation-case[data-value="${value}"][data-pass="true"]`).waitFor();
    }
    await complete(query);
  }
  await page.getByText("3 个程序验证通过", { exact: false }).first().waitFor();
  await page.getByText(/距离阈值 20 → 30/).first().waitFor();
  console.log("课程双测、反思、草稿冲突、成长证据通过");

  await visit(page, "/hardware");
  await page.locator(".skip-hardware").click();
  await page.getByText("确认跳过").click();
  await page.waitForURL("**/backpack");
  await page.locator(".hardware-status-skipped").waitFor();
  await visit(page, "/hardware");
  for (let step = 0; step < 5; step++) await page.locator(".follow-controls .chunky-button").click();
  for (const item of await page.locator(".manual-checks button").all()) await item.click();
  await page.locator(".follow-controls .chunky-button").click();
  await page.waitForURL("**/backpack");
  await page.locator(".hardware-status-completed").waitFor();
  await visit(page, "/hardware");
  await page.locator(".hardware-stepper button").first().click();
  await page.locator(".hardware-stepper button").last().click();
  await page.getByText(/返回成长背包/).first().waitFor();
  assert.equal(await page.locator(".skip-hardware").count(), 0);
  console.log("实体指引跳过、自检与完成后回看通过");

  await visit(page, "/gallery");
  const nightlight = page.locator(".work-card").filter({ hasText: "自动小夜灯" });
  await nightlight.click();
  await page.getByText("运行通关原版").click();
  await page.locator(".run-button:enabled").click();
  await visit(page, "/workshop?course=nightlight");
  await edit(page, 30, 21);
  assert.equal(await page.locator(".workshop-complete-cta").count(), 0);
  await visit(page, "/gallery");
  await nightlight.click();
  page.once("dialog", dialog => dialog.accept());
  await page.getByText("恢复通关原版").click();
  await page.locator(".blocklyBlockCanvas").getByText("30", { exact: true }).first().waitFor();
  await page.locator(".workshop-complete-cta").waitFor();
  assert.equal(await page.locator(".distance-presets button").filter({ hasText: "✓" }).count(), 2);
  await visit(page, "/gallery");
  await page.getByText("＋ 新建作品").click();
  await page.locator(".project-dialog input").fill("星光实验");
  await page.locator(".project-dialog select").first().selectOption("nightlight");
  await page.locator(".project-dialog select").last().selectOption("template");
  await page.getByText("开始创作").click();
  await page.locator(".run-button:enabled").waitFor();
  await page.locator(".blocklyBlockCanvas .blocklyText").filter({ hasText: /^80$/ }).first().waitFor();
  await run.click();
  await lamp.filter({ hasText: "亮灯" }).waitFor();
  const startBlock = page.locator(".blocklyBlockCanvas .blocklyText").filter({ hasText: "当程序开始" }).first();
  const box = await startBlock.boundingBox();
  await page.mouse.move(box.x + 12, box.y + 8);
  await page.mouse.down();
  await page.mouse.move(box.x + 62, box.y + 38, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(200);
  assert.ok((await startBlock.boundingBox()).x > box.x + 20);
  assert.match(await run.innerText(), /暂停/);
  assert.match(await lamp.innerText(), /亮灯/);
  await edit(page, 80, 65);
  await lamp.filter({ hasText: "等待运行" }).waitFor();
  await page.getByRole("button", { name: /版本历史/ }).click();
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.endsWith(":history")) {
        Storage.prototype.setItem = write;
        throw new DOMException("Full", "QuotaExceededError");
      }
      write.call(this, key, value);
    };
  });
  await page.getByText("恢复此版本").first().click();
  await page.locator("dialog [role=alert]").filter({ hasText: "无法备份" }).waitFor();
  await page.locator(".blocklyBlockCanvas .blocklyText").filter({ hasText: /^65$/ }).first().waitFor();
  await page.getByText("恢复此版本").first().click();
  await page.locator(".blocklyBlockCanvas .blocklyText").filter({ hasText: /^80$/ }).first().waitFor();
  const download = page.waitForEvent("download");
  await page.getByText("导出 JSON", { exact: true }).click();
  const file = await (await download).path();
  await visit(page, "/gallery");
  await page.getByText("星光实验", { exact: true }).first().waitFor();
  await page.locator("input[type=file]").setInputFiles(file);
  await page.getByText("改名与说明").nth(1).waitFor();
  await page.getByText("展示", { exact: true }).first().click();
  await page.locator(".run-button:enabled").click();
  await visit(page, "/gallery");
  const finite = {
    format: "iceblock", version: 1, courseId: "nightlight", title: "单次点亮",
    workspace: { blocks: { languageVersion: 0, blocks: [
      { type: "ice_start", next: { block: { type: "ice_set_led", fields: { BRIGHTNESS: 45, COLOR: "#56D6F2" } } } },
    ] } },
  };
  await page.locator("input[type=file]").setInputFiles({
    name: "finite.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(finite)),
  });
  for (const label of ["继续编辑", "展示"]) {
    const card = page.locator(".project-grid article").filter({ hasText: finite.title });
    await card.getByText(label, { exact: label === "展示" }).click();
    await run.click();
    await page.locator(".creative-message").filter({ hasText: "运行结束" }).waitFor();
    assert.equal(await lamp.innerText(), "亮灯 45%");
    assert.equal(await page.locator(".night-room").evaluate(room => room.style.getPropertyValue("--lamp-color")), "#56D6F2");
    await page.getByText("单步", { exact: true }).click();
    assert.equal(await lamp.innerText(), "等待运行");
    await visit(page, "/gallery");
  }
  console.log("实时采样、暂停续跑、单步回退、设备反馈、自由作品和展示重跑通过");

  const stale = await context.newPage();
  await visit(stale, "/workshop");
  await stale.locator(".blocklyMainBackground").waitFor();
  await visit(page, "/login");
  await page.getByText("切换", { exact: true }).click();
  await enter(page, "同学乙");
  await stale.waitForURL("**/login");
  await visit(page, "/gallery");
  await page.getByText("＋ 新建作品").waitFor();
  assert.equal(await page.getByText("改名与说明").count(), 0);
  await visit(page, "/workshop");
  await page.getByText("先去场景里发现问题").waitFor();
  await visit(page, "/settings");
  await page.locator(".reset-card button").click();
  await page.keyboard.press("Escape");
  await page.locator("dialog").waitFor({ state: "hidden" });
  await page.locator(".reset-card button").click();
  await page.getByText("确认删除", { exact: true }).click();
  await page.waitForURL("**/login");
  await page.locator(".student-list button").filter({ hasText: "同学甲" }).click();
  await page.waitForURL("**/camp");
  await visit(page, "/gallery");
  await page.getByText("改名与说明").nth(1).waitFor();
  await visit(page, "/settings");
  const backupDownload = page.waitForEvent("download");
  await page.getByText("下载档案备份").click();
  const archive = await (await backupDownload).path();
  await page.locator(".backup-panel input[type=file]").setInputFiles(archive);
  await page.getByLabel("新档案昵称").fill("恢复同学");
  await page.getByText("恢复到新档案").click();
  await page.waitForURL("**/camp");
  await visit(page, "/gallery");
  await page.getByText("改名与说明").nth(1).waitFor();
  await nightlight.click();
  await page.getByText("复制为自由作品").click();
  await page.locator(".run-button:enabled").waitFor();
  await visit(page, "/login");
  await page.getByText("切换", { exact: true }).click();
  await page.locator(".student-list button").filter({ hasText: "同学甲" }).click();
  await page.waitForURL("**/camp");
  const orphanKey = await page.evaluate(key => {
    const id = localStorage.getItem("iceblock:active:v1").split("|")[0];
    const prefix = "iceblock:student:" + id + ":";
    localStorage.removeItem(prefix + key);
    return Object.keys(localStorage).find(item => item.startsWith(prefix + "iceblock:creative:v1:"));
  }, JOURNEY_STORAGE_KEY);
  assert.ok(orphanKey);
  await visit(page, "/login");
  await enter(page, "独立新档案");
  await visit(page, "/gallery");
  await page.getByText("＋ 新建作品").waitFor();
  assert.equal(await page.getByText("改名与说明").count(), 0);
  assert.ok(await page.evaluate(key => localStorage.getItem(key), orphanKey));
  console.log("切换隔离、旧页失效、删除、原档案恢复与残留作品隔离通过");

  const limited = await browser.newPage();
  monitor(limited);
  await limited.addInitScript(() => {
    Storage.prototype.setItem = () => { throw new DOMException("Full", "QuotaExceededError"); };
  });
  await visit(limited, "/login");
  await limited.locator(".nickname-field input").fill("空间不足");
  await limited.locator(".enter-adventure").click();
  await limited.getByText(/保存失败/).first().waitFor({ timeout: 4000 });
  assert.equal(limited.url(), origin + "/login");
  await visit(limited, "/");
  await limited.getByRole("button", { name: "收藏任务", exact: true }).click();
  await limited.locator(".save-alert").waitFor();
  assert.equal(await limited.getByText("已收藏到成长背包").count(), 0);

  const guest = await browser.newPage();
  monitor(guest);
  await visit(guest, "/gallery");
  await guest.getByText("＋ 新建作品").click();
  await guest.locator(".project-dialog input").fill("访客作品");
  await guest.getByText("开始创作").click();
  await guest.locator(".run-button:enabled").waitFor();
  await visit(guest, "/login");
  await guest.locator(".guest-transfer").waitFor();
  await enter(guest, "独立档案");
  await visit(guest, "/gallery");
  await guest.getByText("＋ 新建作品").waitFor();
  assert.equal(await guest.getByText("访客作品", { exact: true }).count(), 0);
  await visit(guest, "/login");
  await guest.getByText("切换", { exact: true }).click();
  await guest.locator(".student-list button").filter({ hasText: "访客记录" }).click();
  await guest.waitForURL("**/camp");
  await visit(guest, "/login");
  await guest.locator(".guest-transfer input").check();
  await enter(guest, "访客转入");
  await visit(guest, "/gallery");
  await guest.getByText("访客作品", { exact: true }).waitFor();
  await guest.close();

  const growthOnly = await browser.newPage();
  monitor(growthOnly);
  await visit(growthOnly, "/gallery");
  await growthOnly.getByText("＋ 新建作品").click();
  await growthOnly.locator(".project-dialog input").fill("临时练习");
  await growthOnly.getByText("开始创作").click();
  await growthOnly.locator(".run-button:enabled").click();
  await visit(growthOnly, "/gallery");
  growthOnly.once("dialog", dialog => dialog.accept());
  await growthOnly.getByRole("button", { name: "删除", exact: true }).click();
  await growthOnly.getByText("临时练习", { exact: true }).waitFor({ state: "hidden" });
  assert.deepEqual(await growthOnly.evaluate(() => Object.keys(localStorage)), ["iceblock:creative:growth:v1"]);
  await visit(growthOnly, "/login");
  await growthOnly.locator(".guest-transfer input").check();
  await enter(growthOnly, "成长访客");
  await visit(growthOnly, "/backpack");
  await growthOnly.getByText("运行了一次自由创作作品", { exact: true }).first().waitFor();
  await growthOnly.close();
  console.log("访客保留、转入、失败反馈、整档恢复与通关快照通过");

  const legacy = await browser.newPage();
  monitor(legacy);
  legacy.setDefaultTimeout(6000);
  await visit(legacy, "/login");
  await legacy.evaluate(key => {
    localStorage.setItem("iceblock-profile", JSON.stringify({ nickname: "旧档案", avatar: 1 }));
    localStorage.setItem(key, JSON.stringify({ profile: null, stars: 42 }));
  }, JOURNEY_STORAGE_KEY);
  await legacy.reload();
  await legacy.getByText("切换", { exact: true }).click();
  await enter(legacy, "新档案");
  const newKey = await legacy.evaluate(key => Object.keys(localStorage).find(item => item.endsWith(":" + key)), JOURNEY_STORAGE_KEY);
  assert.ok(newKey);
  assert.equal(await legacy.evaluate(key => JSON.parse(localStorage.getItem(key)).stars, newKey), 0);
  assert.equal(await legacy.evaluate(key => JSON.parse(localStorage.getItem(key)).stars, JOURNEY_STORAGE_KEY), 42);
  await legacy.evaluate(key => localStorage.setItem(key, "{broken"), newKey);
  await visit(legacy, "/login");
  await legacy.getByText(/当前档案已损坏/).waitFor();
  await enter(legacy, "恢复档案");
  assert.equal(await legacy.evaluate(key => localStorage.getItem(key), newKey), "{broken");
  await visit(legacy, "/login");
  await legacy.getByText("切换", { exact: true }).click();
  await legacy.locator(".student-list button").filter({ hasText: "旧档案" }).click();
  await legacy.getByText("旧档案！", { exact: true }).waitFor();

  await visit(legacy, "/settings");
  await legacy.locator(".reset-card button").click();
  const beforeDelete = await legacy.evaluate(() => {
    const original = Storage.prototype.removeItem;
    Storage.prototype.removeItem = function (key) {
      if (key === "iceblock-profile") {
        Storage.prototype.removeItem = original;
        throw new DOMException("Denied", "SecurityError");
      }
      original.call(this, key);
    };
    return { ...localStorage };
  });
  await legacy.getByText("确认删除", { exact: true }).click();
  await legacy.getByText(/未能完成删除/).waitFor();
  assert.deepEqual(await legacy.evaluate(() => ({ ...localStorage })), beforeDelete);

  const recoveryContext = await browser.newContext({ viewport: { width: 1280, height: 600 } });
  const recovery = await recoveryContext.newPage();
  monitor(recovery);
  recovery.setDefaultTimeout(6500);
  await visit(recovery, "/");
  await recovery.evaluate(key => {
    localStorage.setItem(key, JSON.stringify({
      stars: {}, activeCourse: "fan", fan: { stage: "building", problemConfirmed: true },
    }));
    localStorage.setItem("iceblock:creative:v1:bad", "{");
  }, JOURNEY_STORAGE_KEY);
  await visit(recovery, "/");
  await recovery.locator('.mission-card a[href="/workshop?course=fan"]').waitFor();
  await recovery.locator(".mission-node:not(.is-available)").first().focus();
  await recovery.keyboard.press("Enter");
  await recovery.getByText("返回推荐", { exact: true }).click();
  await recovery.locator('.mission-card a[href="/workshop?course=fan"]').waitFor();
  const guestMap = await recoveryContext.newPage();
  monitor(guestMap);
  await visit(guestMap, "/");
  await guestMap.locator('.mission-card a[href="/workshop?course=fan"]').waitFor();
  await visit(recovery, "/settings");
  await recovery.getByText(/发现 2 项异常数据/).waitFor();
  const healthyDownload = recovery.waitForEvent("download");
  await recovery.getByText("下载档案备份", { exact: true }).click();
  assert.match((await healthyDownload).suggestedFilename(), /学习档案/);
  await recovery.evaluate(() => localStorage.clear());
  await guestMap.locator(".mission-card h2").filter({ hasText: "自动小夜灯" }).waitFor({ timeout: 6500 });
  await recoveryContext.close();

  const mobile = await browser.newPage({ viewport: { width: 360, height: 740 }, isMobile: engine !== "firefox", hasTouch: true });
  monitor(mobile);
  for (const route of ["/", "/camp", "/lesson", "/backpack", "/gallery", "/settings", "/hardware", "/workshop", "/login"]) {
    await visit(mobile, route);
    await mobile.waitForTimeout(250);
    assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth), route);
    if (route === "/settings") {
      assert.ok(await mobile.locator(".portal-shell").evaluate(el => el.scrollWidth <= el.clientWidth));
      assert.ok(await mobile.locator(".switch").evaluate(el => el.getBoundingClientRect().right <= innerWidth));
    }
    if (route === "/") {
      const openTasks = mobile.locator(".mission-node.is-available");
      assert.equal(await openTasks.count(), 3);
      for (const task of await openTasks.all()) {
        const reachable = await task.evaluate(node => {
          const icon = node.querySelector(".node-shape").getBoundingClientRect();
          const label = node.querySelector(".node-name").getBoundingClientRect();
          return [icon, label].every(rect => rect.left >= 0 && rect.right <= innerWidth &&
            node.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)));
        });
        assert.ok(reachable, await task.innerText());
      }
      await mobile.getByRole("button", { name: "放大地图" }).click();
      await mobile.getByRole("button", { name: "定位当前任务" }).click();
      await mobile.waitForFunction(() => {
        const rect = document.querySelector(".mission-node.selected").getBoundingClientRect();
        return Math.abs(rect.x + rect.width / 2 - innerWidth / 2) < 2;
      });
      const bytes = await mobile.evaluate(() => performance.getEntriesByType("resource").reduce((sum, entry) => sum + entry.transferSize, 0));
      console.log("地图资源字节", bytes);
      assert.ok(bytes < 1500000);
    }
  }
  mobile.setDefaultTimeout(6000);
  await openWorkshop(mobile);
  if (engine === "chromium") {
    const prompt = mobile.waitForEvent("dialog");
    const tap = mobile.locator(".blocklyBlockCanvas .blocklyText").filter({ hasText: /^20$/ }).first().tap();
    const dialog = await prompt;
    assert.match(dialog.message(), /更改值/);
    await dialog.accept("30");
    await tap;
    await mobile.locator(".blocklyBlockCanvas").getByText("30", { exact: true }).first().waitFor();
  }
  await mobile.locator(".workshop-fullscreen").click();
  await mobile.locator('.workshop-fullscreen[aria-pressed="true"]').waitFor();
  assert.ok(await mobile.locator(".blockly-host").evaluate(host => host.clientWidth > 250));
  await mobile.locator(".workshop-fullscreen").click();
  await mobile.locator('.workshop-fullscreen[aria-pressed="false"]').waitFor();
  await mobile.locator(".toolbar-help").last().click();
  await mobile.locator(".beginner-steps").waitFor();
  await mobile.keyboard.press("Escape");
  const draftKey = await mobile.evaluate(() => Object.keys(localStorage).find(key => {
    const value = localStorage.getItem(key);
    return value?.includes('"workspace"') && value.includes('"signature"');
  }));
  assert.ok(draftKey);
  await mobile.evaluate(key => localStorage.setItem(key, "{broken"), draftKey);
  await mobile.reload();
  await mobile.getByText("备份原始草稿").waitFor();
  assert.equal(await mobile.evaluate(key => localStorage.getItem(key), draftKey), "{broken");
  mobile.once("dialog", dialog => dialog.accept());
  await Promise.all([
    mobile.waitForEvent("load"),
    mobile.getByText("清除损坏草稿").click(),
  ]);
  assert.notEqual(await mobile.evaluate(key => localStorage.getItem(key), draftKey), "{broken");
  await mobile.locator(".blocklyBlockCanvas").getByText("20", { exact: true }).first().waitFor();
  await context.setOffline(true);
  await page.locator(".network-alert").waitFor();
  await context.setOffline(false);
  await page.locator(".network-alert").waitFor({ state: "hidden" });
  assert.deepEqual(errors, []);
  console.log("配额失败、删除回滚、损坏草稿、九个手机路由通过");
} finally {
  await browser?.close();
  server.kill();
}
