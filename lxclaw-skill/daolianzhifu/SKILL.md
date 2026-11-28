---
name: daolianzhifu
description: "查询吉林大米批次或订单档案，并根据用户描述完成批次核验、食品质量分诊与售后决策；支持用户上传包装或订单照片。"
metadata: { "openclaw": { "emoji": "🌾" } }
---

# 稻链智服

用于吉林大米批次核验和售后处理。批次号与订单号在本项目中使用同一字段。

## 调用规则

1. 用户提供批次号或订单号时，保留原始编号并调用脚本查询；支持中文句子、空格、下划线和全角字符。
2. 用户描述大米发黄、发黑、霉味、异味、破损、漏气、缺斤少两、退款、退换货等问题时，调用脚本进行业务识别和售后决策。
3. 用户上传包装、订单或问题照片时，把图片的绝对路径传给脚本；图片文字不清时说明需要补充清晰照片，不要猜测编号。
4. 最终回答只使用脚本 JSON 中的 `text` 字段，保留风险提示、待补充信息和档案状态。
5. 默认服务地址为 http://127.0.0.1:4317，可用 --base-url 参数或 DAOLIAN_API_URL 环境变量修改。会话 ID 默认 lxclaw-main，仅用于单人演示；不同用户或对话请传入不同会话 ID。网页端默认会话独立，不会自动共享该上下文。

## 调用命令

```powershell
node scripts/query.mjs --text "用户的原始问题" --session-id "lxclaw-main"
```

图片识别：

```powershell
node scripts/query.mjs --text "请识别图片并核验" --file "图片绝对路径" --session-id "lxclaw-main"
```

脚本输出 JSON。将其中 `text` 作为答复；`source` 为 `remote` 表示已获得扣子智能体回复，`local` 或 `fallback` 表示使用了本地档案和规则回退。
