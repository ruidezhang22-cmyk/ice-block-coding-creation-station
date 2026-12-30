# 小夜灯前两阶段

用户授权自主完成本轮优化和审查。首要目标为儿童在比赛演示中独立预测、调试并通过真实程序验证。限于本地现有课程。验收按 feature_list.json。

1. 引擎席负责 app/features/workshop/{compiler,runtime,types}.ts 与 tests/engine.test.mjs。按开始、循环、判断、两个灯光动作和等待的真实连接执行，拒绝不支持的结构。保留原 API，Program 增加 thenAction，RuntimeStep 增加 delayMs，导出 findCounterexample(program) 返回首个错误距离或 null，覆盖 5 到 100 的整数，优先 29、30。
2. 进度席负责 app/features/journey 和 tests/progress.test.mjs。setProgramValid(valid, signature) 按逻辑签名重置测试，保留已领奖历史，清除未完成旧版无签名成绩。独立挑战存储键 BUG_WORKSPACE_KEY。
3. 助教席负责 tutor.ts 的五级引导和预测解释。界面席负责独立教学组件及样式。二者在第一批完成后并行。
4. 主模型负责 blocks.ts、工坊页面接线、计时与保存，基础练习从错误距离起步，挑战从反向分支起步，草稿隔离。课程按当前程序近远两测和全范围检验解锁。主模型跑构建、回归和浏览器完整流程，另派独立审查，复核修复、归档。

## 教学接口

- tutor.ts 导出 getHint(program: Program | null, error: string, level: number, distance: number): string 和 explainPrediction(program: Program, distance: number, prediction: "on" | "off" | "unsure", actual: "on" | "off"): string。
- TeachingPanel.tsx 具名导出 PredictionDialog，props 为 distance: number、onChoose: (value: "on" | "off" | "unsure") => void、onCancel: () => void。另导出 HintPanel，props 为 level: number、text: string、onNext: () => void、onClose: () => void。level 为 0 时显示求助按钮。主模型控制显隐、状态和高亮。
