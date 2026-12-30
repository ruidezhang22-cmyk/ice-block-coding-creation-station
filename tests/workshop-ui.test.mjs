import assert from "node:assert/strict";
import test from "node:test";
import * as Blockly from "blockly";
import { courses } from "../app/data/courses.ts";
import { createWorkshopToolbox } from "../app/features/workshop/blocks.ts";
import { applyWorkshopLocale, createWorkshopOptions, resolveStartScale } from "../app/features/workshop/inject.ts";
import { beginnerGuideSteps, courseBlockCatalog } from "../app/features/workshop/help.ts";

const ALL_COURSES = [courses.nightlight, courses.alarm, courses.fan];

function toolboxTypes(course) {
  return createWorkshopToolbox(course).contents
    .flatMap((category) => category.contents.map((item) => item.type))
    .sort();
}

test("shared inject applies Chinese Blockly messages including the mobile change-value prompt", () => {
  applyWorkshopLocale(Blockly);
  assert.equal(Blockly.Msg.CHANGE_VALUE_TITLE, "更改值：");
  assert.doesNotMatch(Blockly.Msg.CHANGE_VALUE_TITLE, /Change value/i);
  for (const key of ["DELETE_BLOCK", "COLLAPSE_BLOCK", "CLEAN_UP", "DUPLICATE_BLOCK"]) {
    assert.match(Blockly.Msg[key], /[一-鿿]/);
  }
  applyWorkshopLocale(Blockly);
  assert.equal(Blockly.Msg.CHANGE_VALUE_TITLE, "更改值：");
});

test("shared inject adapts touch zoom and inputs for every course", () => {
  for (const course of ALL_COURSES) {
    const options = createWorkshopOptions(Blockly, course, 0.61);
    assert.equal(options.renderer, "zelos");
    assert.equal(options.sounds, false);
    assert.equal(options.modalInputs, true);
    assert.equal(options.trashcan, true);
    assert.equal(options.zoom.pinch, true);
    assert.equal(options.zoom.controls, true);
    assert.equal(options.zoom.wheel, true);
    assert.equal(options.zoom.startScale, 0.61);
    assert.equal(options.move.drag, true);
    assert.equal(options.move.wheel, true);
    assert.equal(options.theme.name, "iceblock");

    const toolbox = JSON.stringify(options.toolbox);
    for (const type of toolboxTypes(course)) {
      assert.match(toolbox, new RegExp(type));
    }
  }
});

test("narrow hosts start at a smaller zoom while explicit scales are preserved", () => {
  assert.ok(resolveStartScale(360) < resolveStartScale(800));
  assert.ok(resolveStartScale(480) < resolveStartScale(800));
  assert.equal(resolveStartScale(360, 0.5), 0.5);
  assert.equal(resolveStartScale(0), 0.82);
});

test("course block catalog lists every toolbox block with course-specific labels", () => {
  for (const course of ALL_COURSES) {
    const groups = courseBlockCatalog(course);
    const types = groups.flatMap((group) => group.blocks.map((block) => block.type)).sort();
    assert.deepEqual(types, toolboxTypes(course));
    const text = JSON.stringify(groups);
    assert.match(text, /当程序开始/);
    assert.match(text, /一直重复/);
    assert.match(text, /如果……否则……/);
    assert.ok(groups.every((group) => group.blocks.every((block) => block.label.length > 0 && block.purpose.length > 0)));
  }
  assert.match(JSON.stringify(courseBlockCatalog(courses.nightlight)), /小夜灯/);
  assert.match(JSON.stringify(courseBlockCatalog(courses.alarm)), /闹钟/);
  assert.match(JSON.stringify(courseBlockCatalog(courses.fan)), /风车/);
});

test("beginner guide covers touch, mobile input and landscape fullscreen for each course", () => {
  for (const course of ALL_COURSES) {
    const steps = beginnerGuideSteps(course);
    assert.ok(steps.length >= 7);
    const text = steps.map((step) => `${step.title}${step.text}`).join("|");
    assert.match(text, /拖动/);
    assert.match(text, /垃圾桶/);
    assert.match(text, /输入框/);
    assert.match(text, /预测/);
    assert.match(text, /单步/);
    assert.match(text, /全屏/);
    assert.ok(steps.every((step) => step.title.length > 0 && step.text.length > 0));
  }
});
