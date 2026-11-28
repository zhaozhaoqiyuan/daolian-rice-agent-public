import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const args = process.argv.slice(2);
function value(name) {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : '';
}
const text = value('--text');
const filePath = value('--file');
const sessionId = value('--session-id') || 'lxclaw-main';
const base = new URL(value('--base-url') || process.env.DAOLIAN_API_URL || 'http://127.0.0.1:4317');
if (!['http:', 'https:'].includes(base.protocol)) throw new Error('服务地址必须使用 http 或 https');
if (!text && !filePath) throw new Error('请提供 --text 或 --file');

const file = filePath ? {
  name: path.basename(filePath),
  mime: ({'.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp'})[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
  base64: (await fs.readFile(filePath)).toString('base64'),
} : undefined;
if (file && !['image/jpeg','image/png','image/webp'].includes(file.mime)) throw new Error('图片必须是 JPG、PNG 或 WebP');

const response = await fetch(new URL('/api/chat', base), {
  method: 'POST',
  headers: {'Content-Type': 'application/json'},
  body: JSON.stringify({text, sessionId, file}),
  signal: AbortSignal.timeout(195000),
});
const body = await response.json().catch(() => ({}));
if (!response.ok) throw new Error(body.error || `稻链智服服务错误（${response.status}）`);
process.stdout.write(JSON.stringify(body, null, 2));
