# 第九阶段 · 程序与学习记录可靠性

用户授权本阶段自主实施和审查。沿用已有工作树，本地验证，保留旧数据。
- A 写 workshop/compiler.ts、creative/engine.ts、workshop/types.ts 及引擎测试。课程拦截禁用积木，自由程序跳过禁用语句，处理条件、循环和旧画布。
- B 写 creative/projects.ts、CreativeStudio.tsx、ProjectShelf.tsx 与作品测试。实现作品往返、恢复前可靠备份，导出 validateWorkspace(value, courseId) 供主模型校验备份。保持 courseDraft 接口。
- 主模型写 journey、登录、设置、地图、工坊页面、作品展与回归。访客显式保留或转入个人档案，收藏反馈依赖写入结果。按课保存练习与通关画布。版本化整档备份包含作品、历史、成长、草稿和进度，校验后恢复到独立档案，失败回滚。
- 集成后执行 lint、类型、构建、逻辑与浏览器测试、审计，另派独立只读复核，修复并归档。

## 完成记录

两席实施、主模型集成与独立只读审查均已完成。复核发现的深层画布与注释保存、旧空草稿备份、访客仅存成长记录三项问题已修复。最终 123 项测试、三引擎浏览器、依赖审计与构建通过。详见 docs/handoffs/2026-12-30-reliability.md。
