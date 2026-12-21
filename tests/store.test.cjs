const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const C=require('../src/core.js');
function fixture(){
 const cache=new Map(),localStorage={getItem:k=>cache.get(k)||null,setItem:(k,v)=>cache.set(k,v),removeItem:k=>cache.delete(k)};
 const window={BriefCore:C,BRIEFBOT_CONFIG:{},localStorage};
 vm.runInNewContext(fs.readFileSync(require.resolve('../src/store.js'),'utf8'),{window,crypto:crypto.webcrypto});
 return window.BriefStore;
}
const complete=()=>Object.fromEntries(C.QUESTIONS.map(q=>[q.id,{choice:0,note:'konteks yang cukup panjang',defer:false}]));
test('project/interview/approval/match/revision/version snapshot',async()=>{
 const s=fixture(),p=await s.create('Pilot','Klien');
 await assert.rejects(()=>s.lock(p.id,p.token,'PIC',p.revision_no),/Lengkapi/);
 const saved=await s.save(p.id,p.token,complete(),p.revision_no);assert.equal(C.complete(saved.answers),10);
 const client=await s.client(p.token);assert.equal(client.name,p.name);assert.equal('token' in client,false);
 const locked=await s.lock(p.id,p.token,'PIC',client.revision_no);assert.equal(locked.status,'locked');assert.equal(locked.approvals.length,1);
 await assert.rejects(()=>s.save(p.id,p.token,{},locked.revision_no),/terkunci/);
 const match=await s.assess(p.id,{name:'A',score:80,hard:'pass',ratings:{}},locked.revision_no);assert.equal(match.assessments[0].version,1);
 const rev=await s.revision(p.id,{kind:'Koreksi sesuai brief',request:'perbaiki ukuran',fee:0,status:'Dicatat'},match.revision_no);
 const v2=await s.reopen(p.id,'ubah arah',50000,rev.revision_no);assert.equal(v2.version,2);assert.equal(v2.status,'draft');assert.equal(v2.revisions.length,2);
 const changed=await s.save(p.id,null,{...complete(),goal:{choice:1,note:'tujuan baru yang terdokumentasi'}},v2.revision_no);
 assert.equal(changed.approvals[0].answers.goal.choice,0);assert.equal(changed.answers.goal.choice,1);
 await assert.rejects(()=>s.client(p.token),/tidak ditemukan/);
});
test('stale save and stale approval are rejected instead of overwriting newer answers',async()=>{
 const s=fixture(),p=await s.create('Pilot','Klien');
 const newer=await s.save(p.id,p.token,complete(),0);
 await assert.rejects(()=>s.save(p.id,p.token,{},0),/berubah/);
 await assert.rejects(()=>s.lock(p.id,p.token,'PIC',0),/berubah/);
 assert.equal((await s.client(p.token)).revision_no,newer.revision_no);
});
test('rotated and revoked links cannot read or write; guest cannot see designer data',async()=>{
 const s=fixture(),p=await s.create('Pilot','Klien'),newp=await s.rotate(p.id);
 assert.notEqual(newp.token,p.token);assert.equal(newp.token.length,64);
 await assert.rejects(()=>s.client(p.token),/tidak ditemukan/);
 const guest=await s.client(newp.token);assert.equal('token' in guest,false);assert.equal('revisions' in guest,false);assert.equal('assessments' in guest,false);
 await s.revoke(newp.id);
 await assert.rejects(()=>s.save(newp.id,newp.token,complete(),0),/kedaluwarsa/);
 const restored=await s.rotate(p.id);assert.equal((await s.client(restored.token)).name,'Pilot');
});
