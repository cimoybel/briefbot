const {test}=require('node:test');const assert=require('node:assert/strict');
const env={SUPABASE_URL:'https://abcdefghijklmnopqrst.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test'};
const origin='https://briefbot.pages.dev',id='01234567-89ab-cdef-0123-456789abcdef',token='a'.repeat(64);
const req=(op,body={},headers={},method='POST')=>new Request(origin+'/api/'+op,{method,headers:{origin,'content-type':'application/json',...headers},...(method==='POST'?{body:JSON.stringify(body)}:{})});
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json'}});
const session={access_token:'test_access_token',refresh_token:'test_refresh_token',expires_in:3600,user:{id,email:'test@example.invalid',internal:'must not leak'}};
const call=async(...args)=>(await import('../server/api.mjs')).handleApi(...args);
test('login produces only safe user plus secure HTTP-only cookies',async()=>{
 const r=await call(req('login',{email:'user@example.invalid',password:'long-password'}),env,async(url,o)=>{assert.match(url,/grant_type=password/);assert.equal(o.headers.apikey,env.SUPABASE_PUBLISHABLE_KEY);assert.equal(o.headers.Authorization,undefined);return json(session)});
 assert.equal(r.status,200);const payload=await r.text();assert(!payload.includes('test_access_token'));assert(!payload.includes('test_refresh_token'));assert(!payload.includes('internal'));assert.match(payload,/test@example.invalid/);
 const cookies=r.headers.getSetCookie();assert.equal(cookies.length,2);for(const c of cookies){assert.match(c,/HttpOnly/);assert.match(c,/SameSite=Strict/);assert.match(c,/Secure/);assert.match(c,/__Host-bb-/)}assert.equal(r.headers.get('cache-control'),'no-store');
});
test('cross-origin request, GET, unknown endpoint and oversized bodies denied before upstream',async()=>{
 const unused=()=>{throw Error('must not call upstream')};
 assert.equal((await call(req('create',{name:'x',client:'y'},{origin:'https://evil.example'}),env,unused)).status,403);
 assert.equal((await call(req('projects',{}, {},'GET'),env,unused)).status,405);
 assert.equal((await call(req('arbitrary'),env,unused)).status,404);
 assert.equal((await call(req('save',{blob:'x'.repeat(70000)}),env,unused)).status,413);
});
test('guest requests use no owner JWT even when cookies exist',async()=>{
 const r=await call(req('client',{token},{cookie:'__Host-bb-access=owner_access'}),env,async(url,o)=>{assert.match(url,/rpc\/client_project/);assert.equal(o.headers.Authorization,undefined);assert.equal(JSON.parse(o.body).p_token,token);return json({name:'Project',revision_no:0})});
 assert.equal(r.status,200);
});
test('authenticated requests use owner JWT and low-privilege key',async()=>{
 const r=await call(req('projects',{}, {cookie:'__Host-bb-access=owner_access'}),env,async(url,o)=>{assert.match(url,/projects\?select=/);assert.equal(o.headers.Authorization,'Bearer owner_access');assert.equal(o.headers.apikey,env.SUPABASE_PUBLISHABLE_KEY);return json([{id}])});
 assert.equal(r.status,200);assert.equal((await r.json())[0].id,id);
});
test('stale revision returns 409 without exposing DB details',async()=>{
 const r=await call(req('save',{id,token:null,answers:{},expectedRevision:1},{cookie:'__Host-bb-access=owner_access'}),env,async(url,o)=>{const body=JSON.parse(o.body);assert.equal(body.p_expected_revision,1);return json({code:'PT409',message:'private DB detail'},409)});
 assert.equal(r.status,409);assert(!JSON.stringify(await r.json()).includes('private DB detail'));
});
test('invalid token or secret service key rejected without network',async()=>{
 const no=()=>{throw Error('should not fetch')};
 assert.equal((await call(req('client',{token:'weak'}),env,no)).status,422);
 assert.equal((await call(req('session'),{...env,SUPABASE_PUBLISHABLE_KEY:'sb_secret_NEVER'},no)).status,503);
});
test('refresh rotates secure cookies; session response contains no credentials',async()=>{
 let n=0;const r=await call(req('session',{}, {cookie:'__Host-bb-refresh=old_refresh'}),env,async(url,o)=>{
 n++;if(n===1){assert.match(url,/grant_type=refresh_token/);assert.equal(JSON.parse(o.body).refresh_token,'old_refresh');return json(session)}
 assert.equal(o.headers.Authorization,'Bearer test_access_token');return json(session.user)
 });assert.equal(n,2);assert.equal(r.status,200);assert.equal(r.headers.getSetCookie().length,2);assert(!JSON.stringify(await r.json()).includes('token'));
});
test('unauthenticated designer cannot reach REST RPC',async()=>{
 const r=await call(req('create',{name:'test',client:'test'}),env,()=>{throw Error('must not fetch')});
 assert.equal(r.status,401);
});
test('logout expires cookies; upstream response is not exposed',async()=>{
 const r=await call(req('logout',{}, {cookie:'__Host-bb-access=owner_access'}),env,async(url,o)=>{assert.match(url,/logout/);return json({private:'hidden'})});
 assert.equal(r.status,200);assert.deepEqual(await r.json(),{ok:true});assert.equal(r.headers.getSetCookie().length,2);assert(r.headers.getSetCookie().every(c=>c.includes('Max-Age=0')));
});
test('expired refresh session returns signed-out state and clears both cookies',async()=>{
 const r=await call(req('session',{}, {cookie:'__Host-bb-refresh=expired'}),env,async()=>json({error:'invalid_grant'},400));
 assert.equal(r.status,200);assert.deepEqual(await r.json(),{user:null});assert(r.headers.getSetCookie().filter(c=>c.includes('Max-Age=0')).length>=2);
});


test('signup with email confirmation returns a successful confirmation state without a session',async()=>{
 const r=await call(req('signup',{email:'new@example.invalid',password:'long-password'}),env,async(url,o)=>{
  assert.match(url,/\/auth\/v1\/signup$/);
  assert.equal(o.redirect,'manual');
  assert.equal(o.headers.apikey,env.SUPABASE_PUBLISHABLE_KEY);
  return json({id:'new-user-id',email:'new@example.invalid',confirmation_sent_at:'2026-12-21T00:00:00Z'});
 });
 assert.equal(r.status,200);
 assert.deepEqual(await r.json(),{user:null,confirmationRequired:true});
 assert.equal(r.headers.getSetCookie().length,0);
});

test('signup with immediate session returns safe user and secure cookies',async()=>{
 const r=await call(req('signup',{email:'new@example.invalid',password:'long-password'}),env,async()=>json(session));
 assert.equal(r.status,200);
 assert.deepEqual(await r.json(),{user:{id,email:'test@example.invalid'},confirmationRequired:false});
 assert.equal(r.headers.getSetCookie().length,2);
});

test('signup redirect to the same app origin is treated as confirmation-required without following it',async()=>{
 const r=await call(req('signup',{email:'new@example.invalid',password:'long-password'}),env,async(url,o)=>new Response(null,{status:303,headers:{location:origin+'/auth/callback'}}));
 assert.equal(r.status,200);
 assert.deepEqual(await r.json(),{user:null,confirmationRequired:true});
});

test('signup redirect to an unrelated origin is rejected',async()=>{
 const r=await call(req('signup',{email:'new@example.invalid',password:'long-password'}),env,async()=>new Response(null,{status:302,headers:{location:'https://attacker.example/collect'}}));
 assert.equal(r.status,502);
});
