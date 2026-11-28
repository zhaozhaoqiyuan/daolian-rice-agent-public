# 稻链智服

吉林大米批次核验与售后决策智能体。仓库包含可运行的 Web 对话界面、Node 后端、14 条本地批次档案、查询和售后规则、扣子 API 接口、LX Claw 技能文件与启动工具。

## 换一台 Windows 电脑使用

1. 安装 Node.js 24 LTS（最低 22.12），完成后重新打开终端或启动文件。
2. 下载本仓库 ZIP 并解压，或使用 git clone。
3. 双击根目录的 **启动智能体.cmd**。首次启动会安装锁定版本的依赖、构建网页、启动服务并打开浏览器，需要联网下载依赖。
4. 要恢复图片识别和远程 AI 对话，将原电脑根目录的 **.env.local** 私下复制到新电脑的项目根目录，再启动服务。也可以按 .env.example 填写配置。此文件不要上传到 GitHub。

默认地址：http://127.0.0.1:4317。启动器保留已有配置；服务在后台运行，日志位于 .runtime/local/。只运行启动器不会设置 Windows 开机自启。

没有扣子密钥时，本地批次查询和售后规则可以使用。图片识别与远程 AI 需要有效的 COZE_BOT_ID 和 COZE_API_TOKEN，且该智能体已发布到 API 渠道。**本仓库没有导出扣子平台中的原始工作流、知识库和模型配置**，它通过 API 使用你已有的智能体；远程能力仍依赖该账号和平台服务。

## 配置

首次启动自动从 .env.example 生成 .env.local。已有文件不会被覆盖：

~~~dotenv
COZE_API_BASE=https://api.coze.cn
COZE_BOT_ID=你的已发布智能体ID
COZE_API_TOKEN=你的Coze访问令牌
HOST=127.0.0.1
PORT=4317
~~~

修改配置后要重新启动 Node 服务；重复点击启动器会复用已运行的服务。在任务管理器中根据 .runtime/local/server.pid 对应的 PID 结束该服务，再启动即可。不要结束其他项目的 Node 进程。

## 手动启动 / macOS / Linux

~~~sh
npm ci
~~~

将 .env.example 复制为 .env.local，填写所需配置，然后运行：

~~~sh
npm run build
npm start
~~~

开发时先在一个终端运行 npm start，在另一个终端运行 npm run dev。开发网页默认地址为 http://127.0.0.1:5173，API 代理到 4317。npm run preview 仅预览静态构建，完整功能请使用 npm start。

## 数据与行为

- 批次号与本项目中的订单号使用同一查询字段，支持中文句子、全角字符、大小写、空格和下划线。
- 本地编号精确匹配，不能用相似编号冒充命中。档案中的“待补充”“未找到”“接口失败”会保留，命中记录并不代表所有字段均已核验。
- 识别批次查询、售后处理及复合问题；售后规则给出风险分级、留证与人工复核建议，不自动退款。
- 图片经后端上传到扣子；失败时显示识别失败并请求手动输入编号。
- 会话上下文保存在服务内存，重启后清空。批次 JSON/CSV 是现有项目数据快照，不表示已连接生产系统实时数据库。

本地数据源为 src/data.js，规则为 src/query.js。knowledge/ 内附可导入的 JSON、CSV 与字段说明。修改数据源后执行 npm run export:data 更新导出文件，再重新构建和启动。

## 验证

~~~sh
npm test
npm run build
node tools/public-access/smoke-test.mjs http://127.0.0.1:4317
~~~

验证真实扣子接口（需要已配置密钥，可能产生平台用量）：

~~~sh
node tools/public-access/smoke-test.mjs http://127.0.0.1:4317 --remote --require-remote
~~~

## 临时公网 / 云端部署

双击 **启动临时公网.cmd** 可以生成临时分享网址，脚本首次会从 Cloudflare 官方 GitHub 下载 cloudflared。当前网址写入根目录的 公网访问地址.txt。公网工具使用默认 4317 端口，请保持默认 PORT，并让 HOST 为 127.0.0.1 或 0.0.0.0。

临时分享依赖本机开机、联网和服务运行，地址重建后可能变化。tools/public-access/auto-public.ps1 是持续检查服务的前台循环，运行它本身不会安装开机自启。

若需关机后仍能访问，可在 Render 导入仓库，使用 render.yaml：构建 npm ci && npm run build，启动 npm start，HOST=0.0.0.0，并在平台环境变量中填写 COZE_BOT_ID 和 COZE_API_TOKEN。本次 GitHub 更新不会自动创建或验证云端部署。

## LX Claw 与项目结构

推荐使用 lxclaw-skill/daolianzhifu/。在 LX Claw 中导入该技能后，先启动本项目服务，再调用技能脚本。默认服务在本机 4317；可通过 DAOLIAN_API_URL 或 --base-url 指向其他部署地址。不同用户或会话应传入不同的 --session-id；默认 lxclaw-main 仅适用于单人演示，网页自动生成的会话不会自动与该 ID 共享上下文。

- src/：网页、批次档案和本地规则。
- server/：Node HTTP 服务、扣子聊天和图片上传。
- public/：背景图片及静态资源。
- knowledge/：本地档案导出与使用说明。
- docs/：当前架构、接口和迁移说明。
- lxclaw-skill/：LX Claw 技能及调用脚本。
- tools/：一键启动、数据导出、临时公网和检查工具。
- render.yaml：云端部署模板。

API 密钥、临时网址、运行日志、机器安装状态、依赖与构建目录不提交到仓库。
