const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const read=name=>fs.readFileSync(path.join(__dirname,'src',name),'utf8');
const cloud=process.env.CF_PAGES==='1'||process.env.BRIEFBOT_CLOUD==='1';
let html=read('index.template.html');
for(const [tag,file] of Object.entries({CSS:'style.css',CONFIG:'config.js',CORE:'core.js',STORE:'store.js',APP:'app.js'})){
const value=tag==='CONFIG'?'window.BRIEFBOT_CONFIG = { cloudEnabled: '+cloud+' };':read(file);
html=html.replace('/*'+tag+'*/',()=>value)}
fs.mkdirSync(path.join(__dirname,'public'),{recursive:true});
fs.writeFileSync(path.join(__dirname,'public','index.html'),html);
const hashes=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>"'sha256-"+crypto.createHash('sha256').update(m[1]).digest('base64')+"'");
const headers="/*\n  Referrer-Policy: no-referrer\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n  Strict-Transport-Security: max-age=15552000\n  Content-Security-Policy: default-src 'self'; script-src "+hashes.join(' ')+"; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'\n";
fs.writeFileSync(path.join(__dirname,'public','_headers'),headers);
console.log('Built public/index.html ('+(cloud?'cloud':'demo')+')');
