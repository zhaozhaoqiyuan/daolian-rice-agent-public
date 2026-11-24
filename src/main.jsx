import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Search, Send, Paperclip, ShieldCheck, Headphones, Image as ImageIcon, ChevronRight, CircleHelp, RotateCcw, CheckCircle2, AlertTriangle, Clock3, Sparkles, Database, Menu, X } from 'lucide-react';
import { records, quickPrompts } from './data';
import './styles.css';
import { queryLocal } from './query.js';

const initialMessages = [{ role:'assistant', type:'welcome', text:'你好，我是稻链智服。你可以输入批次号查询商品档案，描述大米遇到的问题，或上传包装、订单及问题照片。图片中的编号不清晰时，我会请你补充，不会猜测编号。' }];
const isLocalPage = ['127.0.0.1', 'localhost', '[::1]'].includes(window.location.hostname);

function StatusPill({ status }) {
  const cls = status === '已查询' ? 'ok' : status === '待补充' ? 'pending' : status === '接口失败' || status === '未找到' ? 'warn' : 'neutral';
  return <span className={`status-pill ${cls}`}><span className="status-dot" />{status}</span>;
}

function RecordPanel({ record, issue }) {
  if (!record && issue?.afterSales) return <aside className="detail-panel empty-panel"><div className="empty-icon"><Headphones size={22}/></div><h3>售后处理建议</h3><p>已识别商品异常。请保留实物、包装与购买凭证，联系商家核实。补充完整编号后可继续核对档案。</p>{issue.highRisk && <div className="decision-card danger"><AlertTriangle size={18}/><div><strong>先停止食用，保留证据</strong><p>仅凭描述不能判断实物是否安全；如有身体不适，请及时就医。</p></div></div>}</aside>;
  if (!record) return <aside className="detail-panel empty-panel"><div className="empty-icon"><Database size={22}/></div><h3>等待批次核验</h3><p>输入完整批次号后，这里会展示对应的本地商品档案。</p><div className="empty-note"><ShieldCheck size={16}/> 本地导入档案 · 非实时监管查询</div></aside>;
  const highRisk = issue?.highRisk;
  return <aside className="detail-panel">
    <div className="panel-heading"><div><span className="eyebrow">TRACE RESULT</span><h2>批次核验结果</h2></div><StatusPill status={record.status}/></div>
    <div className="record-id"><span>订单号 / 批次号 · 本地档案已匹配</span><strong>{record.id}</strong></div>
    <div className="product-line"><div className="rice-mark">稻</div><div><strong>{record.product}</strong><span>{record.origin} · {record.variety}</span></div></div>
    <div className="data-grid">
      <div><span>生产日期</span><b>{record.date}</b></div><div><span>保质期</span><b>{record.shelf}</b></div>
      <div><span>质量等级</span><b>{record.grade}</b></div><div><span>质检编号</span><b>{record.qc}</b></div>
      <div><span>加工企业</span><b>{record.processor}</b></div><div><span>经销门店</span><b>{record.store}</b></div>
    </div>
    <div className="result-block"><span className="block-label">质检结论</span><p className={/^合格/.test(record.qcConclusion) ? 'success-copy' : 'warning-copy'}>{record.qcConclusion}</p></div>
    <div className="result-block"><span className="block-label">流通与仓储</span><p>{record.warehouse}；{record.channel}</p></div>
    <div className={`decision-card ${highRisk ? 'danger' : record.status !== '已查询' ? 'caution' : ''}`}>
      {highRisk ? <AlertTriangle size={18}/> : record.status !== '已查询' ? <Clock3 size={18}/> : <CheckCircle2 size={18}/>}<div><strong>{highRisk ? '建议进入人工售后复核' : record.status === '已查询' ? '当前档案可用于现场核验' : '原始档案状态需人工核实'}</strong><p>{highRisk ? '请停止食用，保留包装、批次信息与购买凭证，联系商家处理。' : record.note}</p></div>
    </div>
  </aside>;
}

function App() {
  const [messages, setMessages] = useState(initialMessages);
  const [input, setInput] = useState('');
  const [record, setRecord] = useState(null);
  const [issue, setIssue] = useState(null);
  const [activeNav, setActiveNav] = useState('对话工作台');
  const [mobileNav, setMobileNav] = useState(false);
  const [health, setHealth] = useState(null);
  const [sending, setSending] = useState(false);
  const [attachment, setAttachment] = useState(null);
  const sharedSession = new URLSearchParams(window.location.search).get('session');
  const sessionId = useRef(sharedSession && /^[\w-]{1,80}$/.test(sharedSession) ? sharedSession : crypto.randomUUID());
  const inputRef = useRef(null);
  const streamRef = useRef(null);
  const [lastId, setLastId] = useState(null);
  useEffect(() => {
    const check = async () => {
      try {
        const response = await fetch('/api/health', { signal: AbortSignal.timeout(8000) });
        if (!response.ok) throw new Error('health check failed');
        setHealth(await response.json());
      } catch {
        // The dev proxy can briefly restart while the local service is still healthy.
        try {
          if (!isLocalPage) throw new Error('Public access uses the same-origin API');
          const response = await fetch('http://127.0.0.1:4317/api/health', { signal: AbortSignal.timeout(8000) });
          if (!response.ok) throw new Error('direct health check failed');
          setHealth(await response.json());
        } catch { setHealth({configured:false,offline:true}); }
      }
    };
    check();
  }, []);
  useEffect(() => { if (streamRef.current) streamRef.current.scrollTop = streamRef.current.scrollHeight; }, [messages]);

  const stats = useMemo(() => ({ total: records.length, verified: records.filter(r => r.status === '已查询').length, pending: records.filter(r => r.status !== '已查询').length }), []);

  const runQuery = async (raw) => {
    const text = raw.trim();
    if ((!text && !attachment) || sending) return;
    const file = attachment;
    setMessages(prev => [...prev, {role:'user',text:text || '请识别这张图片并协助核验。',image:file?.url}]);
    setInput('');
    setAttachment(null);
    setSending(true);
    try {
      const payload = JSON.stringify({text,sessionId:sessionId.current,file:file?{name:file.name,mime:file.mime,base64:file.base64}:undefined});
      let response;
      try {
        response = await fetch('/api/chat', {method:'POST',headers:{'Content-Type':'application/json'},body:payload,signal:AbortSignal.timeout(195000)});
      } catch (error) {
        // Keep the local demo usable when Vite's proxy is restarting.
        if (!isLocalPage) throw error;
        response = await fetch('http://127.0.0.1:4317/api/chat', {method:'POST',headers:{'Content-Type':'application/json'},body:payload,signal:AbortSignal.timeout(195000)});
      }
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || '服务暂不可用');
      setIssue(result.issue);setRecord(result.record);setLastId(result.lastId || result.record?.id || lastId);
      if(result.remote)setHealth(h=>({...h,remote:result.remote}));
      setMessages(prev=>[...prev,{role:'assistant',text:result.text,record:result.record,source:result.source,notice:result.notice}]);
    } catch (error) {
      const result=queryLocal(text,lastId);
      setIssue(result.issue);setRecord(result.record);setLastId(result.lastId);
      setMessages(prev=>[...prev,{role:'assistant',text:(file?'图片尚未识别，请重试或手动输入编号。\n\n':'')+result.text,source:'fallback',notice:'已使用本地档案与规则生成建议。'}]);
      setHealth(h=>({...h,remote:{state:'error'}}));
    } finally {setSending(false);}
  };

  const handleSubmit = (e) => { e?.preventDefault(); runQuery(input); };
  const handleUpload = (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 10 * 1024 * 1024) { alert('请选择 10MB 以内的图片文件'); return; }
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)){alert('请使用 JPG、PNG 或 WebP 图片');return;}
    const reader = new FileReader();
    reader.onload=()=>setAttachment({name:file.name,mime:file.type,base64:String(reader.result).split(',')[1],url:URL.createObjectURL(file)});
    reader.readAsDataURL(file);
    e.target.value='';
  };

  return <div className="app-shell">
    <div className="ambient ambient-one"/><div className="ambient ambient-two"/>
    <header className="topbar"><div className="brand"><div className="brand-icon">稻</div><div><strong>稻链智服</strong><span>吉林大米智能服务台</span></div></div><div className="top-actions"><div className="live-state"><span/>{health?.remote?.state==='connected'?'智能体已连接':health?.remote?.state==='error'?'远程暂不可用 · 本地查询可用':health?.configured?'接入已配置 · 等待对话验证':health?'本地档案模式':'正在检查连接'}</div><button className="icon-btn mobile-only" onClick={() => setMobileNav(v=>!v)}>{mobileNav ? <X size={19}/> : <Menu size={19}/>}</button><div className="avatar">DL</div></div></header>
    <div className="layout">
      <nav className={`sidebar ${mobileNav ? 'open' : ''}`}>
        <div className="nav-label">工作空间</div>
        {[['对话工作台',Sparkles],['批次核验',ShieldCheck],['售后决策',Headphones]].map(([label,Icon]) => <button key={label} className={`nav-item ${activeNav===label ? 'active' : ''}`} onClick={()=>{setActiveNav(label);setMobileNav(false);if(label==='批次核验')setInput('请查询批次号 ');if(label==='售后决策')setInput('我的大米');inputRef.current?.focus()}}><Icon size={17}/><span>{label}</span>{label==='对话工作台' && <span className="nav-live"/>}</button>)}
        <div className="nav-label data-label">数据连接</div><div className="connection"><div className="connection-icon"><Database size={15}/></div><div><strong>本地批次档案</strong><span>批次索引 · {stats.total} 条</span></div><CheckCircle2 size={15} className="connection-check"/></div>
        <div className="sidebar-bottom"><div className="mini-stat"><span>已归档批次</span><strong>{stats.total}</strong></div><div className="mini-stat"><span>状态已查询</span><strong>{stats.verified}</strong></div><div className="mini-stat"><span>需核实</span><strong>{stats.pending}</strong></div><p>编号精确查询 · 售后处理 · 图片理解</p></div>
      </nav>
      {mobileNav && <div className="scrim" onClick={()=>setMobileNav(false)}/>} 
      <main className="workspace">
        <section className="chat-column">
          <div className="workspace-heading"><div><span className="eyebrow">智能体对话</span><h1>把每一袋米的来路，讲清楚</h1><p>输入批次号、订单号或描述商品异常，查询导入档案并获取售后处理建议。</p></div><div className="heading-mark"><div className="mark-ring"><span>稻</span></div><span>Trace<br/>with care</span></div></div>
          <div className="chat-window">
            <div className="chat-stream" ref={streamRef} aria-live="polite">{messages.map((m,i)=><div className={`message-row ${m.role}`} key={i}><div className={`message-avatar ${m.role}`}>{m.role==='assistant' ? '稻' : '你'}</div><div className="message-body"><div className="message-meta">{m.role==='assistant' ? '稻链智服' : '当前会话'}<span>{i===0?'现在':'刚刚'}</span></div><div className="message-bubble">{m.source && <div className="answer-source">{m.source === 'remote' ? '智能体回复' : '本地档案与规则'}</div>}{m.image && <img className="uploaded-thumb" src={m.image} alt="上传的包装或订单图片"/>}<p>{m.text.split('\n').map((line,j)=><React.Fragment key={j}>{line}{j<m.text.split('\n').length-1 && <br/>}</React.Fragment>)}</p>{m.notice && <div className="notice">{m.notice}</div>}{m.record && <button className="inline-result" onClick={()=>setRecord(m.record)}><span><ShieldCheck size={14}/>{m.record.id}</span><ChevronRight size={15}/></button>}</div></div></div>)}{sending && <div className="typing"><span/><span/><span/>正在核验与整理回复，请稍候…</div>}</div>
            <div className="quick-row">{quickPrompts.map(p=><button key={p.label} onClick={()=>{setInput(p.value);inputRef.current?.focus()}}>{p.label}<ChevronRight size={13}/></button>)}</div>
            {attachment && <div className="attachment-preview"><img src={attachment.url} alt="待发送的照片"/><span>{attachment.name}</span><button onClick={()=>{URL.revokeObjectURL(attachment.url);setAttachment(null)}} aria-label="移除图片"><X size={16}/></button></div>}<form className="composer" onSubmit={handleSubmit}><label className="attach-btn" title="选择包装、订单或问题照片"><Paperclip size={18}/><input type="file" accept="image/jpeg,image/png,image/webp" disabled={sending} onChange={handleUpload}/></label><input ref={inputRef} value={input} onChange={e=>setInput(e.target.value)} placeholder="输入批次号、订单号或描述遇到的问题…"/><button className="send-btn" type="submit" aria-label="发送" disabled={sending || (!input.trim() && !attachment)}><Send size={17}/></button></form>
            <div className="composer-hint"><span><CircleHelp size={13}/> 照片最多10MB · 发送后进行识别</span><span>Enter 发送 · 可继续追问“再查一下刚才那个编号”</span></div>
          </div>
        </section>
        <RecordPanel record={record} issue={issue}/>
      </main>
    </div>
  </div>;
}

createRoot(document.getElementById('root')).render(<App />);


