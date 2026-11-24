# 在 LX Claw 软件中接入

1. 先启动稻链智服本地服务：

   ```powershell
   node "C:\codex\项目\稻链智服——吉林大米批次核验与售后决策智能体\server\index.mjs"
   ```

2. 在 LX Claw 中打开“技能”或“工作区”，导入本目录 `稻链智服`。
3. 启用技能后，在 LX Claw 主对话输入：`请用稻链智服查询批次号 JL-CGH-2025-09-0037`。
4. 如果只需要完整网页演示，在 LX Claw 的网页工作区打开 `http://127.0.0.1:4317/?session=lxclaw-main`。

网页会话和 LX Claw 主对话调用同一个本地接口，并通过 `lxclaw-main` 共用会话上下文；网页负责可视化展示，技能负责让 LX Claw 主对话调用查询能力。
