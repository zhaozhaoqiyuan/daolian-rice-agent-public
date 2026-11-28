# 本地批次档案

batch-records.json 和 batch-records.csv 由 src/data.js 自动导出，共 14 条记录。CSV 使用 UTF-8 BOM，方便 Excel 打开。运行 npm run export:data 更新。

| 字段 | 含义 |
| --- | --- |
| id | 批次号，本演示同时作为订单号 |
| product / variety | 商品名称规格 / 品种 |
| origin / processor | 产地 / 加工企业 |
| date / shelf / grade | 生产日期 / 保质期 / 等级 |
| qc / qcConclusion | 质检编号 / 质检结论 |
| warehouse / channel / store | 仓储 / 流通链路 / 门店 |
| status / note | 档案状态 / 补充说明 |

这些文件是当前运行代码的数据快照，包含明确标记的演示记录和异常状态。它们不是从扣子在线知识库重新下载的原始附件，也不代表实时业务数据库。重新导入平台时，以 id 建立精确检索字段；编号相似不得视为同一条记录。

档案存在“待补充”“未找到”“接口失败”等状态时应保留原文和缺失原因，不应把缺失字段推断成合格或不合格。查到基础商品信息与完成完整追溯核验是不同结果。
