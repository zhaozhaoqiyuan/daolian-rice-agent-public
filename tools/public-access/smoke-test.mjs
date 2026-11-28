import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { records } from '../../src/data.js';
const base = new URL(process.argv[2]).origin;
async function chat(text, sessionId = randomUUID(), origin = base) {
  return fetch(base + '/api/chat', {method: 'POST', headers: {'Content-Type': 'application/json', Origin: origin}, body: JSON.stringify({text, sessionId}), signal: AbortSignal.timeout(90000)});
}
const page = await fetch(base, {signal: AbortSignal.timeout(30000)});
assert.equal(page.status, 200);
const html = await page.text();
assert.match(html, /稻链智服/);
const assets = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map(m => new URL(m[1], base).href);
assert.ok(assets.length >= 2);
for (const asset of assets) assert.equal((await fetch(asset)).status, 200, asset);
assert.equal((await fetch(base + '/rice-trace-chat-bg-clean.png')).status, 200);
const health = await (await fetch(base + '/api/health')).json();
assert.equal(health.status, 'ok');
assert.equal(typeof health.configured, 'boolean');
if (process.argv.includes('--require-remote')) assert.equal(health.configured, true, 'Remote credentials required');
for (const record of records) {
  const response = await chat('请查询订单号 ' + record.id);
  assert.equal(response.status, 200, record.id);
  const result = await response.json();
  assert.equal(result.record.id, record.id);
  assert.equal(result.record.product, record.product);
}
const sessionA = randomUUID(), sessionB = randomUUID();
await (await chat(records[0].id, sessionA)).json();
await (await chat(records[1].id, sessionB)).json();
assert.equal((await (await chat('再查一下刚才那个编号', sessionA)).json()).record.id, records[0].id);
assert.equal((await (await chat('再查一下刚才那个编号', sessionB)).json()).record.id, records[1].id);
assert.equal((await (await chat('JL-UNKNOWN-2099-01-9999')).json()).record, null);
assert.equal((await chat(records[0].id, randomUUID(), 'https://unrelated.invalid')).status, 403);
for (const name of ['/.env.local', '/server/index.mjs']) assert.equal((await fetch(base + name)).status, 404);
console.log(JSON.stringify({publicUrl: base, remoteConfigured: health.configured, page: 'passed', assets: 'passed', recordCount: records.length, sameOriginPost: 'passed', separateSessions: 'passed', unknownId: 'passed', unrelatedOriginBlocked: 'passed', privateFilesBlocked: 'passed'}, null, 2));
if (process.argv.includes('--remote')) {
  const response = await chat('我买的大米包装破损了，批次号 JL-CGH-2025-09-0037，需要提供哪些资料？');
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.ok(result.text);
  assert.equal(result.issue.afterSales, true);
  if (process.argv.includes('--require-remote')) assert.equal(result.source, 'remote', 'Remote API must actually answer');
  console.log(JSON.stringify({afterSales: 'passed', source: result.source, remoteState: result.remote?.state, replyPreview: result.text.slice(0, 500)}, null, 2));
}
