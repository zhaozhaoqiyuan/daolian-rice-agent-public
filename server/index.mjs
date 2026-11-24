import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { queryLocal } from '../src/query.js';
import { extractIds, findRecord } from '../src/data.js';
import { createCoze } from './coze.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
try { process.loadEnvFile(path.join(root,'.env.local')); } catch {}
const port=Number(process.env.PORT || 4317);
const base=process.env.COZE_API_BASE || 'https://api.coze.cn';
if (base !== 'https://api.coze.cn') throw new Error('Only the configured Coze CN API host is supported');
const configured=Boolean(process.env.COZE_API_TOKEN && process.env.COZE_BOT_ID);
const coze=createCoze({base,token:process.env.COZE_API_TOKEN,botId:process.env.COZE_BOT_ID});
const sessions=new Map();
let lastRemote={state:configured?'configured':'unconfigured',checkedAt:null};
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.ico':'image/x-icon'};
function json(res,status,value) {res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(value));}
function allowsOrigin(req) {
  if (!req.headers.origin) return true;
  const localOrigins = new Set(['http://127.0.0.1:5173','http://localhost:5173','http://127.0.0.1:'+port,'http://localhost:'+port]);
  if (localOrigins.has(req.headers.origin)) return true;
  try {
    const origin = new URL(req.headers.origin);
    return ['http:', 'https:'].includes(origin.protocol) && origin.origin === req.headers.origin && origin.host === req.headers.host;
  } catch { return false; }
}
function validFile(file) {
  if (!file) return;
  if (!['image/jpeg','image/png','image/webp'].includes(file.mime) || typeof file.base64!=='string' || !/^[A-Za-z0-9+/]*={0,2}$/.test(file.base64)) throw new Error('请使用 PNG、JPG 或 WebP 图片');
  if (Buffer.byteLength(file.base64,'base64')>10*1024*1024) throw new Error('图片不能超过 10MB');
}
const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  const origin=req.headers.origin;
  if (origin && allowsOrigin(req)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  }
  if (req.method==='OPTIONS') return res.writeHead(204).end();
  try {
    if (url.pathname==='/api/health' && req.method==='GET') return json(res,200,{status:'ok',configured,remote:lastRemote,mode:'hybrid'});
    if (url.pathname==='/api/chat' && req.method==='POST') {
      const origin=req.headers.origin;
      if (!allowsOrigin(req)) return json(res,403,{error:'不允许的请求来源'});
      let raw='';for await(const chunk of req) { raw+=chunk;if(Buffer.byteLength(raw)>15*1024*1024)return json(res,413,{error:'请求过大'}); }
      let body;try {body=JSON.parse(raw);}catch{return json(res,400,{error:'无效请求'});}
      const text=typeof body.text==='string'?body.text.trim():'';
      if((!text && !body.file) || text.length>12000)return json(res,400,{error:'请输入问题（最多12000字）或选择图片'});
      try{validFile(body.file);}catch(e){return json(res,400,{error:e.message});}
      const sid=typeof body.sessionId==='string'&&/^[\w-]{1,80}$/.test(body.sessionId)?body.sessionId:randomUUID();
      if(sessions.size>500)for(const [key,s] of sessions)if(Date.now()-s.at>3600000)sessions.delete(key);
      const session=sessions.get(sid)||{userId:'rice-'+randomUUID(),lastId:null,conversationId:null};
      if(session.busy)return json(res,409,{error:'上一条问题仍在处理中，请等待回答'});
      session.busy=true;session.at=Date.now();sessions.set(sid,session);
      try {
        const local=queryLocal(text,session.lastId);
        session.lastId=local.lastId;
        // Exact text-ID lookup stays deterministic; free-form and photo questions call the real agent.
        if(!body.file && local.record && !local.issue.afterSales){return json(res,200,{...local,sessionId:sid,source:'local',remote:lastRemote});}
        if(configured) {
          try {
            const remote=await coze.chat({text,userId:session.userId,conversationId:session.conversationId,file:body.file,context:local.record?JSON.stringify(local.record):null});
            session.conversationId=remote.conversationId || session.conversationId;
            lastRemote={state:'connected',checkedAt:new Date().toISOString()};
            const candidates=extractIds(remote.text);
            const recognized=body.file&&candidates.length===1?findRecord(candidates[0]):null;
            if(recognized) session.lastId=recognized.id;
            return json(res,200,{text:remote.text,record:recognized||local.record,issue:local.issue,sessionId:sid,source:'remote',remote:lastRemote});
          }catch(e) {
            lastRemote={state:'error',checkedAt:new Date().toISOString()};
            return json(res,200,{...local,text:(body.file?'图片远程识别暂未成功，未生成识别结果。请手动输入完整编号。\n\n':'')+local.text,sessionId:sid,source:'fallback',notice:e.message,remote:lastRemote});
          }
        }
        return json(res,200,{...local,sessionId:sid,source:'local',notice:'远程配置未完成，当前使用本地档案与规则',remote:lastRemote});
      } finally {session.busy=false;}
    }
    if(url.pathname.startsWith('/api/'))return json(res,404,{error:'接口不存在'});
    if(req.method!=='GET'&&req.method!=='HEAD')return json(res,405,{error:'不支持的请求方式'});
    const relative=decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname);
    const filename=path.resolve(root,'dist','.'+relative);
    if(!filename.startsWith(path.join(root,'dist')+path.sep))return json(res,403,{error:'不允许的路径'});
    const data=await fs.readFile(filename);
    res.writeHead(200,{'Content-Type':mime[path.extname(filename)]||'application/octet-stream','X-Content-Type-Options':'nosniff','Cache-Control':'no-cache'});res.end(req.method==='HEAD'?undefined:data);
  }catch(e){if(!res.headersSent)json(res,e.code==='ENOENT'?404:500,{error:e.code==='ENOENT'?'资源未找到':'服务暂时异常，请重试'});else res.end();}
});
const host=process.env.HOST || '127.0.0.1';
server.listen(port,host,()=>console.log(`Rice agent service: http://${host}:${port}; remote configured=${configured}`));
