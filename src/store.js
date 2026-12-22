(function(root){
const C=root.BriefCore, cfg=root.BRIEFBOT_CONFIG||{}, cloud=cfg.cloudEnabled===true;
const storage=window.localStorage, KEY='briefbot.demo.v1';
const uid=()=>[...crypto.getRandomValues(new Uint8Array(32))].map(x=>x.toString(16).padStart(2,'0')).join('');
const now=()=>new Date().toISOString();
const copy=v=>JSON.parse(JSON.stringify(v));
const sampleAnswers=Object.fromEntries(C.QUESTIONS.map((q,i)=>[q.id,{choice:[0,0,1,1,2,1,0,1,0,0][i],note:['Identitas lama kurang menonjol di rak; ingin lebih mudah dikenali.','Keluarga muda dan pekerja yang membeli kopi untuk dinikmati sehari-hari.','Kopi lokal yang diracik transparan, pelayanan personal.','Hangat seperti kedai lingkungan.','Nama harus mudah diingat.','Hindari warna neon.','Jangan memakai ikon cangkir generik.','Label botol 5 cm dan stiker kemasan.','Tidak ada logo induk.','Nadia, pemilik bisnis.'][i],defer:false}]));
const expiry=()=>new Date(Date.now()+14*86400000).toISOString();
const baseProject=(name,client,planTier='project')=>({id:uid(),token:uid(),token_expires_at:expiry(),revision_no:0,plan_tier:planTier,ai_token_limit:planTier==='studio'?60000:planTier==='project'?50000:0,ai_tokens_used:0,ai_usage_log:[],name,client,status:'draft',answers:{},version:1,approvals:[],assessments:[],revisions:[],created_at:now()});
const seed=()=>[{...baseProject('Kopi Ruang Sore','Ruang Sore'),answers:sampleAnswers}];
let data=[];
if(!cloud){
 try{data=JSON.parse(storage.getItem(KEY)||'null')}catch{data=null}
 if(!Array.isArray(data))data=seed();
 for(const p of data){if(!p.token_expires_at)p.token_expires_at=expiry();if(!Number.isInteger(p.revision_no))p.revision_no=0;if(!p.plan_tier)p.plan_tier='project';if(!Number.isInteger(p.ai_token_limit))p.ai_token_limit=p.plan_tier==='studio'?60000:p.plan_tier==='project'?50000:0;if(!Number.isInteger(p.ai_tokens_used))p.ai_tokens_used=0;if(!Array.isArray(p.ai_usage_log))p.ai_usage_log=[];}
 storage.setItem(KEY,JSON.stringify(data));
}
// No auth token in localStorage. Remove v0.1's obsolete session if present.
try{storage.removeItem('briefbot.auth.v1')}catch{}
function persist(){storage.setItem(KEY,JSON.stringify(data))}
function syncLocal(){try{const current=JSON.parse(storage.getItem(KEY)||"null");if(Array.isArray(current))data=current}catch{}}
function find(id){syncLocal();const p=data.find(x=>x.id===id);if(!p)throw Error('Proyek tidak ditemukan.');return p;}
function findToken(token){syncLocal();const p=data.find(x=>x.token===token&&Date.parse(x.token_expires_at)>Date.now());if(!p)throw Error('Tautan tidak ditemukan atau kedaluwarsa.');return p;}
function guest(p){const {token,token_expires_at,assessments,revisions,...safe}=copy(p);safe.approvals=p.status==='locked'?safe.approvals.slice(-1):[];return safe;}
function check(p,expected){if(p.revision_no!==expected)throw Error('Brief berubah. Muat ulang proyek sebelum melanjutkan.');}
function draft(p){if(p.status!=='draft')throw Error('Brief terkunci. Buat perubahan versi terlebih dahulu.')}
function touch(p){p.revision_no++;persist();}
const local={
 cloud:false,session:null,async init(){},
 async list(){syncLocal();return copy(data)},async client(token){return guest(findToken(token))},
 async create(name,client){syncLocal();const p=baseProject(name,client);data.unshift(p);persist();return copy(p)},
 async save(id,token,answers,expected){const p=token?findToken(token):find(id);draft(p);check(p,expected);p.answers=copy(answers);touch(p);return token?guest(p):copy(p)},
 async lock(id,token,approver,expected){const p=findToken(token);draft(p);check(p,expected);if(C.blockers(p.answers).length)throw Error('Lengkapi seluruh jawaban sebelum menyetujui.');if(!approver.trim())throw Error('Nama penyetuju wajib diisi.');p.status='locked';p.approvals.push({version:p.version,approver:approver.trim(),at:now(),answers:copy(p.answers)});touch(p);return guest(p)},
 async reopen(id,note,fee,expected){const p=find(id);check(p,expected);if(p.status!=='locked')throw Error('Brief belum terkunci.');p.revisions.push({id:uid(),version:p.version,request:note,kind:'Change order',fee,status:'Disepakati',at:now()});p.version++;p.status='draft';p.token=uid();p.token_expires_at=expiry();touch(p);return copy(p)},
 async assess(id,record,expected){const p=find(id);check(p,expected);if(p.status!=='locked')throw Error('Kunci brief dahulu.');p.assessments.push({...copy(record),version:p.version,at:now()});touch(p);return copy(p)},
 async revision(id,record,expected){const p=find(id);check(p,expected);if(p.status!=='locked')throw Error('Kunci brief dahulu.');p.revisions.push({...copy(record),id:uid(),version:p.version,at:now()});touch(p);return copy(p)},
 async rotate(id){const p=find(id);p.token=uid();p.token_expires_at=expiry();persist();return copy(p)},
 async revoke(id){const p=find(id);p.token_expires_at=now();persist();return copy(p)},
 async recordAssistUsage(id,questionId,estimatedTokens){const p=find(id);const add=Math.max(0,Math.min(5000,Number(estimatedTokens)||0));const nextUsed=p.ai_tokens_used+add;if(p.ai_token_limit>0&&nextUsed>p.ai_token_limit)throw Error('Kuota token simulasi proyek habis. Gunakan mode lokal gratis atau tambah kuota.');p.ai_tokens_used=nextUsed;p.ai_usage_log.push({version:p.version,questionId,tokens:add,mode:'local-simulation',at:now()});touch(p);return copy(p)},
 async setPlanQuota(id,planTier,tokenLimit){const p=find(id);const tier=['demo','project','studio'].includes(planTier)?planTier:'project';p.plan_tier=tier;p.ai_token_limit=Math.max(0,Math.min(500000,Number(tokenLimit)??0));persist();return copy(p)}
};
let session=null;
async function request(op,body={}){
 let resp;try{resp=await fetch('/api/'+op,{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify(body)})}catch{throw Error('Koneksi server gagal. Coba lagi.')}
 let result;try{result=await resp.json()}catch{throw Error('API cloud belum tersedia. Periksa konfigurasi hosting.')}
 if(!resp.ok){if(resp.status===401)session=null;throw Error(result?.error||'Permintaan gagal.');}
 return result;
}
const remote={
 cloud:true,get session(){return session},
 async init(){const r=await request('session');session=r.user?{user:r.user}:null;},
 async login(email,password){const r=await request('login',{email,password});if(!r.user)throw Error('Sesi belum terbentuk. Konfirmasi email terlebih dahulu.');session={user:r.user}},
 async signup(email,password){const r=await request('signup',{email,password});session=r.user?{user:r.user}:null;return {user:r.user||null,confirmationRequired:r.confirmationRequired===true}},
 async logout(){try{await request('logout')}finally{session=null}},
 async list(){return request('projects')},
 async client(token){return request('client',{token})},
 async create(name,client){return request('create',{name,client})},
 async save(id,token,answers,expectedRevision){return request('save',{id,token,answers,expectedRevision})},
 async lock(id,token,approver,expectedRevision){return request('approve',{token,approver,expectedRevision})},
 async reopen(id,note,fee,expectedRevision){return request('reopen',{id,note,fee,expectedRevision})},
 async assess(id,record,expectedRevision){return request('assess',{id,record,expectedRevision})},
 async revision(id,record,expectedRevision){return request('revision',{id,record,expectedRevision})},
 async rotate(id){return request('rotate',{id})},
 async revoke(id){return request('revoke',{id})}
};
root.BriefStore=cloud?remote:local;
})(window);
