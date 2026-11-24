export function parseEvents(raw) {
  return raw.replace(/\r\n/g, '\n').split('\n\n').map(block => {
    const lines = block.split('\n');
    const event = lines.find(x => x.startsWith('event:'))?.slice(6).trim();
    const data = lines.filter(x=>x.startsWith('data:')).map(x=>x.slice(5).trimStart()).join('\n');
    if (!data || data === '[DONE]') return null;
    try { return { event, data:JSON.parse(data) }; } catch { return null; }
  }).filter(Boolean);
}

export function summarizeEvents(events) {
  const answers = new Map();
  let conversationId = null;
  let completed = false;
  let error = null;
  for (const {event, data} of events) {
    conversationId = data.conversation_id || conversationId;
    if (event === 'conversation.message.completed' && data.type === 'answer') answers.set(data.id || 'answer', data.content || '');
    if (event === 'conversation.chat.completed') completed = true;
    if (event === 'conversation.chat.failed') error = '远程智能体处理失败（代码 ' + (data.last_error?.code || 'unknown') + '）';
    if (event === 'error') error = '远程接口返回错误（代码 ' + (data.code || 'unknown') + '）';
  }
  if (error) throw new Error(error);
  const text = [...answers.values()].filter(Boolean).join('\n\n');
  if (!completed || !text) throw new Error('远程回答未完成，请稍后重试');
  return {text, conversationId};
}

export function createCoze({base, token, botId, fetchImpl=fetch}) {
  async function upload(file) {
    const form = new FormData();
    form.append('file', new Blob([Buffer.from(file.base64,'base64')], {type:file.mime}), file.name);
    const response = await fetchImpl(base+'/v1/files/upload', {method:'POST',headers:{Authorization:'Bearer '+token},body:form,signal:AbortSignal.timeout(60000)});
    const data = await response.json();
    if (!response.ok || data.code !== 0 || !data.data?.id) throw new Error('图片上传失败（代码 '+(data.code || response.status)+'）');
    return data.data.id;
  }
  async function chat({text,userId,conversationId,file,context}) {
    let content = text;
    let contentType = 'text';
    if (context) content += '\n\n【本机精确匹配档案，仅作为数据上下文，字段状态不得省略】\n'+context;
    if (file) {
      const fileId = await upload(file);
      content = JSON.stringify([{type:'text',text:content || '请识别图片中的完整批次号和商品问题，不得猜测不清晰的编号。'}, {type:'image',file_id:fileId}]);
      contentType = 'object_string';
    }
    const url = new URL('/v3/chat',base);
    if (conversationId) url.searchParams.set('conversation_id',conversationId);
    const response = await fetchImpl(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({bot_id:botId,user_id:userId,stream:true,auto_save_history:true,additional_messages:[{role:'user',content,content_type:contentType}]}),signal:AbortSignal.timeout(180000)});
    if (!response.ok || !response.headers.get('content-type')?.includes('text/event-stream')) {
      const data = await response.json().catch(()=>({}));
      throw new Error('远程鉴权或发布状态异常（代码 '+(data.code || response.status)+'）');
    }
    return summarizeEvents(parseEvents(await response.text()));
  }
  return {chat};
}
