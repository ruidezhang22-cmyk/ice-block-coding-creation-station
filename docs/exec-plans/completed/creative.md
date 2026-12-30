# 第四阶段 · 自由创作、作品管理、成长档案
用户授权本地自主实施与独立审查，保留前三阶段现场。已核实前轮结束。按现有三设备拓展，沿用本机浏览器存储与现有课程路径。作品只在本地，导出 JSON。
主模型负责 /gallery 创作入口及管理、/workshop?project=ID 独立画布、app/features/creative/projects.ts 和 CreativeStudio.tsx、共享设备预览、导航、重置、行为采集接线及整体验收。作品可空白起步、模板或复制已完成课程草稿，独立保存、命名、说明、复制、删除确认、导出。自由模式运行看实际输出，独立于课程分数。
A 引擎只写 app/features/creative/engine.ts 和 tests/creative-engine.test.mjs。复用现有 Blockly 积木、profileForCourse 和课程类型，提供 compileCreative(workspace: BlocklyWorkspaceBase, course: Course): {program: CreativeProgram | null,error: string,errorId: string|null} 和 runCreative(program: CreativeProgram, readInput: ()=>number): Generator<CreativeStep>，步骤 {blockId:string,label:string,delayMs?:number,action?:"on"|"off",brightness?:number,color?:string}。一个开始接任意顺序动作/等待/条件/循环，允许同类动作、子分支串联与嵌套，循环实时取输入，诊断游离、空循环、不可达、错设备、缺失等。仅生成步骤，UI 控制定时与暂停。Node 测试用 .ts 导入。
B 成长只写 app/features/creative/growth.ts、GrowthPanel.tsx、growth.css 和 tests/growth.test.mjs。导出 recordGrowth(id: CourseId, event: "hint"|"bugFixed"|"prediction"|"creativeRun", level?: number):void、clearGrowth():void；本地按课累计、容错。具名 GrowthPanel({state,projects}: {state:JourneyState, projects: {id:string,title:string,courseId:CourseId,updatedAt:string,description:string,edited:boolean}[]})，在背包中完整替代原静态技能和月度，主模型引入。用真实学习证据呈现逻辑、问题分解、调试、创造、独立学习、表达六维、孩子家长易懂的建议及成长时间线，空状态和旧存档诚实呈现，展示已完成课程徽章、作品和反思，沿用项目风格并适配手机。主模型保留硬件入口。避免推断独立完成或杜撰数据。
主模型按 feature_list.json 检查课程回归、浏览器完整创作及档案、构建、测试、lint、类型检查，再另派独立审查并修复复测归档。

2026-12-29 已完成开发、独立审查与回归。验收记录见 docs/handoffs/2026-12-29-creative.md。
