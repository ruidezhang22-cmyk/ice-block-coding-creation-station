# 第三阶段 · 三课共用教学流程
用户授权本地自主开发与独立审查。沿用前两阶段未提交现场，已核实无在途任务。选取地图中两项 ready 课程。以 /lesson 和 /workshop 的 ?course=alarm 或 fan 选择课程，默认 nightlight。三课共享观察、问题、教学、Blockly、双测、总结流程。小夜灯保留原路径、存档、硬件流程。
主模型写 app/data/courses.ts，导出 CourseId = 'nightlight' | 'alarm' | 'fan'、Course 类型和 courses: Record<CourseId, Course>。Course 字段 id: CourseId, asset: 'nightlight'|'sunriseAlarm'|'windmill', title, skill, badge, input, unit, on, off, output, goal 均 string，stars,xp,min,max,threshold,starter,initial 均 number，operator: 'LT'|'GT', presets: [number,number]。on 表示目标条件为真时的动作，near 代表目标为真。闹钟按清晨已过分钟 > 29 响铃，风车按温度 > 25 高速，否则低速。全整数域验证。
执行 A 写 app/features/workshop 下 blocks,compiler,runtime,tutor,useWorkspace,useSimulation 及 tests/course-engine.test.mjs。useSimulation、useWorkspace、getHint 末尾追加 course: Course 默认小夜灯。Program 和回调保持兼容。
执行 B 写 app/features/journey 和 tests/course-progress.test.mjs。state[id] 共享进度结构，state.activeCourse: CourseId，useJourney() 现有所有课程操作末尾加可选 id 默认 nightlight，startNightlight(id) 激活。journey-state.ts 导出 workspaceKey(id,challenge)。兼容旧版，分课验签、奖励幂等、清理隔离。
主模型负责其余页面、TeachingPanel、导航和验收。按 feature_list.json 逐课实测，跑全套测试、构建、lint、类型检查，另派独立审查，复核修复并归档。
