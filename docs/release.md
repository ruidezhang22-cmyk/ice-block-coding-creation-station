# 冰块编程本地档案版 · 发布与回退

## 构建和验收

使用 Node 22.18 以上和 package.json 指定的 pnpm。开发机安装 Chrome 后执行以下命令。浏览器测试会单独启动本地生产服务并使用临时浏览器档案，默认端口 5197。

```sh
pnpm install --frozen-lockfile
pnpm verify
pnpm exec playwright-core install firefox webkit
TEST_ENGINE=firefox pnpm test:browser
TEST_ENGINE=webkit pnpm test:browser
```

验收包括类型、lint、构建、Worker 渲染、逻辑测试、浏览器流程和锁文件依赖审计。浏览器测试核对页面标题、脚本和图片的 HTTP 错误、Blockly 媒体来源及未捕获异常。Worker 响应头由构建产物测试直接检查。首次加载地图的资源预算为 150 万字节。大体积 Blockly 按需加载。控件图标和光标来自安装包的 media 目录，升级 Blockly 时同步更新 public/blockly 的图片、光标和许可。升级直接依赖时复核 pnpm-workspace.yaml 的版本覆盖和依赖审计结果。

## 生产候选

将同次构建的 dist/client 与 dist/server 作为一个版本保留，记录 server/BUILD_ID 与对应源码版本。使用 HTTPS 和固定站点域名，浏览器按来源保存档案。文件导入恢复自由作品，学习进度保存在本机。切换档案用于区分学生，任何可操作该浏览器的人都能切换。家长说明见 /settings#privacy。

生产入口为 worker/index.ts。预发布检查首页、登录、营地、工坊、作品、背包返回 200 和正确标题，检查 Worker 的安全响应头、图片与脚本加载。使用测试档案完成一门课、导出导入作品并确认刷新后能继续。浏览器断网应显示提示。发生渲染错误时提供重载与返回营地，当前标签页 sessionStorage 的 iceblock:last-fault 仅保存最近异常类别和时间。线上请求失败率、告警接收人及日志留存由实际托管环境配置。

## 回退

如页面持续 5xx、资源加载失败或学习记录异常，暂停放量。用独立进程或部署版本启动上一套完整产物，先核对六条路由和资源，再切回流量。同一 Node 进程混载不同产物可能导致 500。保留此前版本静态资源，避免旧页面加载失败。回退不清空本机存储。用测试档案验证旧进度、作品、切换和重新加载，再决定是否恢复发布。

本地演练覆盖相邻构建的独立 Worker 进程。真实公网域名、托管流量切换、真机与实体套件需在目标环境验收。

## 第十三阶段候选检查

在候选地址执行 `node scripts/check-release.mjs http://127.0.0.1:5197`，发布后将地址替换为目标 HTTPS 来源。脚本校验 /healthz 的服务和版本、七页标题、地图、Blockly 控件及分享图。任一请求超时、重定向、状态码或内容类型不符都会以非零状态退出。健康接口检查服务响应，模拟器执行和档案读写由浏览器回归覆盖。

托管侧可定期运行该命令，将非零退出和 Worker 的 request_failed 事件接入站点告警。事件仅含类别和状态码。新版本同步调整健康接口、探针和产物测试中的版本标记。还需在有权限的站点配置接收人、验证告警送达并核对域名证书。回退时按上一版本对应的探针验收。原图保存在 assets/originals，公开图片放在 public。
