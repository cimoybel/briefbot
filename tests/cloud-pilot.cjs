// REAL Supabase contract check. Run explicitly with TWO dedicated test accounts.
// Creates one synthetic project in account A; no real client data, no deletion.
// Never put passwords in this file. Never use service-role or sb_secret keys.
const assert=require('node:assert/strict'),C=require('../src/core.js');
const {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY:key,BB_TEST_A_EMAIL,BB_TEST_A_PASSWORD,BB_TEST_B_EMAIL,BB_TEST_B_PASSWORD}=process.env;
if(!SUPABASE_URL||!/^https:\/\/[a-z0-9]{10,40}\.supabase\.co\/?$/.test(SUPABASE_URL)||!/^sb_publishable_[\w-]+$/.test(key||'')||![BB_TEST_A_EMAIL,BB_TEST_A_PASSWORD,BB_TEST_B_EMAIL,BB_TEST_B_PASSWORD].every(Boolean)||BB_TEST_A_EMAIL===BB_TEST_B_EMAIL){
 console.error('Set SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and two distinct dedicated test account email/password environment variables.');process.exit(2);
}
const base=SUPABASE_URL.replace(/\/$/,'');
const call=async(path,{method='GET',body,auth}={})=>{
 const r=await fetch(base+path,{method,headers:{apikey:key,'Content-Type':'application/json',...(auth?{Authorization:'Bearer '+auth}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(15000),redirect:'error'});
 let value;try{value=await r.json()}catch{value=null};return {ok:r.ok,status:r.status,value};
};
const rpc=(name,body,auth)=>call('/rest/v1/rpc/'+name,{method:'POST',body,auth});
const login=async(email,password)=>{const r=await call('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}});assert(r.ok,'Login account failed');assert(r.value.access_token);return r.value.access_token;};
const good=(r,label)=>{assert(r.ok,label+' failed HTTP '+r.status+' '+(r.value?.code||''));console.log('PASS',label);return r.value};
const denied=(r,label)=>{assert(!r.ok,label+' unexpectedly allowed');console.log('PASS',label)};
(async()=>{
 const A=await login(BB_TEST_A_EMAIL,BB_TEST_A_PASSWORD),B=await login(BB_TEST_B_EMAIL,BB_TEST_B_PASSWORD);
 const p=good(await rpc('create_project',{p_name:'PILOT TEST '+Date.now(),p_client:'Synthetic client'},A),'A creates project');
 const listB=good(await call('/rest/v1/projects?select=id',{auth:B}),'B reads own project list');assert(!listB.some(x=>x.id===p.id),'B can see A project');console.log('PASS B cannot see A project');
 denied(await call('/rest/v1/projects?select=id'),'anon table access denied');
 denied(await rpc('save_interview',{p_id:p.id,p_token:null,p_answers:{},p_expected_revision:0},B),'B cannot write A project');
 denied(await rpc('rotate_invite',{p_id:p.id},B),'B cannot rotate A invite');
 denied(await rpc('client_project',{p_token:'f'.repeat(64)}),'invalid invitation denied');
 const client=good(await rpc('client_project',{p_token:p.token}),'valid invitation reads client view');
 for(const field of ['token','owner_id','assessments','revisions'])assert(!(field in client),'guest sees private field '+field);
 console.log('PASS guest response redaction');
 denied(await rpc('approve_brief',{p_token:p.token,p_approver:'TEST PIC',p_expected_revision:p.revision_no}),'incomplete brief cannot lock');
 const answers=Object.fromEntries(C.QUESTIONS.map(q=>[q.id,{choice:0,note:'Konteks pengujian sintetis yang cukup panjang',defer:false}]));
 const saved=good(await rpc('save_interview',{p_id:null,p_token:p.token,p_answers:answers,p_expected_revision:p.revision_no}),'guest saves complete answers');
 denied(await rpc('save_interview',{p_id:null,p_token:p.token,p_answers:{},p_expected_revision:p.revision_no}),'stale save rejected');
 denied(await rpc('approve_brief',{p_token:p.token,p_approver:'TEST PIC',p_expected_revision:p.revision_no}),'stale approval rejected');
 const locked=good(await rpc('approve_brief',{p_token:p.token,p_approver:'TEST PIC',p_expected_revision:saved.revision_no}),'current version approval');
 assert.equal(locked.status,'locked');
 denied(await rpc('save_interview',{p_id:null,p_token:p.token,p_answers:{},p_expected_revision:locked.revision_no}),'locked answers cannot change');
 const reopened=good(await rpc('reopen_brief',{p_id:p.id,p_reason:'Synthetic change order',p_fee:0,p_expected_revision:locked.revision_no},A),'A reopens new version');
 assert.equal(reopened.version,2);assert.equal(reopened.approvals[0].version,1);assert.notEqual(reopened.token,p.token);
 denied(await rpc('client_project',{p_token:p.token}),'previous version link rejected');
 good(await rpc('client_project',{p_token:reopened.token}),'new version link works');
 good(await rpc('revoke_invite',{p_id:p.id},A),'A revokes invite');
 denied(await rpc('client_project',{p_token:reopened.token}),'revoked invitation rejected');
 console.log('CLOUD CHECK PASSED. One synthetic test project remains in account A.');
})().catch(e=>{console.error('CLOUD CHECK FAILED:',e.message);process.exitCode=1;});
