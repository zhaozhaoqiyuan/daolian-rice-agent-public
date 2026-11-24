import { detectIssue, extractIds, findRecord } from './data.js';

export function queryLocal(text, lastId = null) {
  const ids = extractIds(text);
  const issue = { ...detectIssue(text), raw: text };
  const inherit = !ids.length && /刚才|上一|再查|那个编号|这袋|这款|这个/.test(text);
  const id = ids[0] || (inherit ? lastId : null);
  if (ids.length > 1) return { issue, record: null, lastId, text: '识别到多个编号：' + ids.join('、') + '。请先指定一个要核验的编号，避免将不同商品混在一起。' };
  const record = id ? findRecord(id) : null;
  if (record && issue.afterSales) issue.direction = 'both';
  const parts = [];
  if (id && record) {
    parts.push(`已在本地档案中精确匹配：${record.id}\n商品：${record.product}\n产地：${record.origin}\n加工企业：${record.processor}\n生产日期：${record.date}；保质期：${record.shelf}\n质量等级：${record.grade}\n质检编号：${record.qc}\n档案质检结论：${record.qcConclusion}\n仓储：${record.warehouse}\n流通：${record.channel}\n经销门店：${record.store}\n原始记录状态：${record.status}\n备注：${record.note}`);
    if (record.status === '未找到') parts.push('注意：本地存在这条商品资料，但原始状态写为“未找到”，与该行内容有冲突。需要人工核实追溯完整性，不能认定为已完成全链路核验。');
    if (record.status === '接口失败') parts.push('“接口失败”是原始档案字段，本页面没有调用质检接口；质检结果仍待核实。');
    parts.push('以上是导入档案记录，不能单凭档案判定手中实物安全，也不代表实时监管认证。');
  } else if (id) {
    parts.push(`本地档案未找到编号 ${id} 的精确记录。请核对完整编号；不会用其他批次的数据代替。`);
  }
  if (issue.afterSales) {
    parts.push(issue.highRisk
      ? '已识别为食品质量售后问题。发黑、霉味等异常需要谨慎处理：\n1. 请先停止食用；仅凭文字不能判断具体原因。\n2. 保留剩余大米、外包装、批次号和购买凭证，拍摄问题部位照片。\n3. 联系购买门店或商家，申请售后核实，退换或退款结果以核实和适用规则为准。\n4. 如食用后出现身体不适，请及时就医，并保留相关记录。'
      : '已识别为售后问题。请保留外包装、商品现状照片和购买凭证，联系购买商家核实破损、数量或退换诉求；具体处理需结合凭证、商品现状与适用规则。');
    parts.push(record ? '请补充：何时购买、是否开封、如何储存，以及问题部位的清晰照片。' : '请补充完整批次号（本项目也作为订单查询号）、购买时间、开封及储存情况。即使暂时没有编号，也可以先按以上建议处理。');
  } else if (!id) {
    parts.push('请提供完整批次号或描述遇到的问题，例如“JL-CGH-2025-09-0037”或“我的大米发黑”。当前为本地档案查询与售后规则模式，图片 OCR 和远程智能体尚未接通。');
  }
  return { text: parts.join('\n\n'), record, issue, lastId: id || lastId };
}
