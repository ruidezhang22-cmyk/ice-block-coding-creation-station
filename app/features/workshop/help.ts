import type { Course } from "../../data/courses.ts";
import { profileForCourse, resolveCourse } from "./blocks.ts";

export type BlockCatalogItem = { type: string; label: string; purpose: string };
export type BlockCatalogGroup = { name: string; colour: string; blocks: BlockCatalogItem[] };
export type BeginnerStep = { title: string; text: string };

export function courseBlockCatalog(course?: Course): BlockCatalogGroup[] {
  const active = resolveCourse(course);
  const profile = profileForCourse(active);
  return [
    {
      name: "开始",
      colour: "#FFB63F",
      blocks: [
        { type: "ice_start", label: "🚩 当程序开始", purpose: "程序从这里出发，只能放一块。" },
      ],
    },
    {
      name: "控制",
      colour: "#67C96B",
      blocks: [
        { type: "ice_repeat", label: "一直重复", purpose: `反复观察${profile.sensor}，让${profile.subject}持续工作。` },
        { type: "ice_if_else", label: "如果……否则……", purpose: "条件成立走“那么”，不成立走“否则”。" },
        { type: "ice_wait", label: "等待 1 秒", purpose: `让${profile.subject}停一会儿，再重新观察${profile.sensor}。` },
      ],
    },
    {
      name: "传感",
      colour: "#38BBD8",
      blocks: [
        { type: profile.compareType, label: profile.sensorPhrase, purpose: `读取${active.input}，和数字比一比。` },
      ],
    },
    {
      name: profile.outputCategory,
      colour: "#FF7C70",
      blocks: [
        {
          type: profile.onType,
          label: profile.onLabel,
          purpose: active.id === "nightlight" ? "点亮小夜灯，可以调亮度（1–100%）和颜色。" : `${profile.onLabel}，让${profile.device}${profile.onProse}。`,
        },
        {
          type: profile.offType,
          label: profile.offLabel,
          purpose: `${profile.offLabel}，让${profile.device}${profile.offProse}。`,
        },
      ],
    },
  ];
}

export function beginnerGuideSteps(course?: Course): BeginnerStep[] {
  const active = resolveCourse(course);
  const profile = profileForCourse(active);
  return [
    { title: "拖出积木", text: "点左侧分类，按住积木拖到画布中间。" },
    { title: "连接积木", text: "把积木的凸口对准凹口，松手就会吸在一起。" },
    { title: "拆下或删除", text: "把积木拖回左侧积木箱，或拖到右下角垃圾桶；点“撤销”也能退回一步。" },
    { title: "修改数字", text: "点积木上的数字就能改；手机上会弹出输入框，输入数字后点确定。" },
    { title: "先猜再运行", text: `点“运行”，先选一个预测，再观察${profile.device}的变化。` },
    { title: "单步观察", text: "点“›|”前进一步，“|‹”后退一步，“↺”复位。" },
    { title: "测试两种场景", text: `运行时拖动${active.input}滑块，下一次测量会读到新值。点场景按钮可从头测试，两种场景都出现 ✓ 才算通过。` },
    { title: "需要帮助", text: "点小冰的求助按钮，会从第 1 级提示开始陪你找答案。" },
    { title: "手机横屏全屏", text: "把手机横过来，再点右上角“全屏”，画布和预览会并排显示。" },
  ];
}
