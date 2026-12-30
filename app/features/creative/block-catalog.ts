import { courses } from "../../data/courses.ts";

export type BlockCatalogItem = {
  type: string;
  label: string;
  hint: string;
  device?: string;
};

export type BlockCatalogGroup = {
  name: string;
  tone: "orange" | "green" | "blue" | "red";
  items: BlockCatalogItem[];
};

export const BLOCK_CATALOG: BlockCatalogGroup[] = [
  {
    name: "开始",
    tone: "orange",
    items: [
      { type: "ice_start", label: "当程序开始", hint: "程序从这里出发，后面接上要执行的动作。" },
    ],
  },
  {
    name: "控制",
    tone: "green",
    items: [
      { type: "ice_repeat", label: "一直重复", hint: "反复执行里面的积木，适合不断观察环境。" },
      { type: "ice_if_else", label: "如果……那么……否则……", hint: "根据条件选择一条路来执行。" },
      { type: "ice_wait", label: "等待 N 秒", hint: "让程序暂停一小会儿再继续。" },
    ],
  },
  {
    name: "传感",
    tone: "blue",
    items: [
      { type: "ice_compare_distance", label: "距离 小于/大于 N 厘米", hint: "读取距离传感器，判断有人靠近还是走远。", device: courses.nightlight.title },
      { type: "ice_compare_time", label: "清晨已过 N 分钟", hint: "读取计时器，判断时间到了没有。", device: courses.alarm.title },
      { type: "ice_compare_temp", label: "温度 大于/小于 N ℃", hint: "读取温度，判断天气热还是凉。", device: courses.fan.title },
    ],
  },
  {
    name: "灯光",
    tone: "red",
    items: [
      { type: "ice_set_led", label: "点亮小夜灯", hint: "设置亮度和颜色，让小夜灯亮起来。", device: courses.nightlight.title },
      { type: "ice_led_off", label: "关闭小夜灯", hint: "让小夜灯熄灭。", device: courses.nightlight.title },
    ],
  },
  {
    name: "闹钟",
    tone: "red",
    items: [
      { type: "ice_ring_bell", label: "闹钟响铃", hint: "让闹钟响起来。", device: courses.alarm.title },
      { type: "ice_bell_off", label: "闹钟静音", hint: "让闹钟安静下来。", device: courses.alarm.title },
    ],
  },
  {
    name: "风车",
    tone: "red",
    items: [
      { type: "ice_fan_high", label: "风车高速转动", hint: "让风车转得快。", device: courses.fan.title },
      { type: "ice_fan_low", label: "风车低速转动", hint: "让风车转得慢。", device: courses.fan.title },
    ],
  },
];
