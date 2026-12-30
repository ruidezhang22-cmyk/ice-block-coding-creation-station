export const taskCatalog = {
  nightlight: { title: "自动小夜灯", cardImage: "/task-nightlight-v1.jpg", imageAlt: "自动小夜灯任务插画", assetStatus: "existing", sceneImage: "/task-nightlight-scene-v1.webp" },
  trafficLight: { title: "智能红绿灯", cardImage: "/task-traffic-light-v1.jpg", imageAlt: "智能红绿灯任务插画", assetStatus: "existing" },
  windmill: { title: "会转动的风车", cardImage: "/task-windmill-v1.jpg", imageAlt: "会转动的风车任务插画", assetStatus: "existing" },
  candyCalculator: { title: "糖果店计算器", cardImage: "/task-candy-calculator-v1.webp", imageAlt: "糖果店计算器任务插画", assetStatus: "new" },
  treehouseSignal: { title: "树屋信号灯", cardImage: "/task-treehouse-signal-v1.jpg", imageAlt: "树屋信号灯任务插画", assetStatus: "existing" },
  mazeGame: { title: "迷宫小游戏", cardImage: "/task-maze-v1.jpg", imageAlt: "迷宫小游戏任务插画", assetStatus: "existing" },
  sunriseAlarm: { title: "阳光闹钟", cardImage: "/task-voice-alarm-v1.jpg", imageAlt: "阳光闹钟任务插画", assetStatus: "existing" },
  smartGarden: { title: "智慧菜园", cardImage: "/task-watering-v1.jpg", imageAlt: "智慧菜园任务插画", assetStatus: "existing" },
  mountainSafetyLight: { title: "山路安全灯", cardImage: "/task-mountain-safety-light-v1.webp", imageAlt: "山路安全灯任务插画", assetStatus: "new" },
  cloudClassifier: { title: "云端分类师", cardImage: "/task-cloud-classifier-v1.webp", imageAlt: "云端分类师任务插画", assetStatus: "new" },
  campPathLights: { title: "点亮营地小路", cardImage: "/task-path-lights-v1.jpg", imageAlt: "点亮营地小路任务插画", assetStatus: "existing" },
} as const;

export type TaskId = keyof typeof taskCatalog;

export function taskFor<T extends TaskId>(id: T): (typeof taskCatalog)[T] {
  return taskCatalog[id];
}
