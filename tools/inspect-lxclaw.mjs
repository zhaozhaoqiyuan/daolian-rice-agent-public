import fs from 'node:fs';
const filename='D:/比赛/LXClaw/resources/app.asar';
const fd=fs.openSync(filename,'r');const head=Buffer.alloc(16);fs.readSync(fd,head,0,16,0);
const size=head.readUInt32LE(12);const headerSize=head.readUInt32LE(4);
const raw=Buffer.alloc(size);fs.readSync(fd,raw,0,size,16);const header=JSON.parse(raw.toString());
const files=[];function walk(tree,prefix=''){for(const [name,item] of Object.entries(tree.files||{})){const p=prefix+'/'+name;if(item.files)walk(item,p);else files.push({path:p,...item});}}walk(header);
const wanted=files.filter(f=>!f.path.includes('node_modules') && /\.(js|json|html)$/.test(f.path));
for(const item of wanted) {
  if(!item.offset)continue;
  const buf=Buffer.alloc(item.size);fs.readSync(fd,buf,0,item.size,8+headerSize+Number(item.offset));
  const source=buf.toString('utf8');
  if(process.argv.includes('--list')){console.log(item.path,item.size);continue;}
  for(const pattern of [/[^\n]{0,120}(?:iframe|webview|loadURL|openExternal|workspacePath|OPENCLAW_STATE_DIR|skillsPath|\.lxclaw|saveDir|userData)[^\n]{0,160}/g]) {
    const matches=source.match(pattern);if(matches)console.log(item.path+'\n'+matches.slice(0,35).join('\n'));
  }
}
fs.closeSync(fd);
