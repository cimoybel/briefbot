const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');const C=require('../src/core.js');
test('app mounts and offers project actions in a DOM stub',async()=>{
 const roots={app:{innerHTML:'',addEventListener(){}},modal:{innerHTML:'',open:false},toast:{textContent:''}};
 const document={getElementById:id=>roots[id]||null,addEventListener(){}};
 const window={addEventListener(){}};
 const project={id:'one',token:'tok',name:'Client <script>',client:'Studio',status:'draft',version:1,answers:{},approvals:[],revisions:[],assessments:[],created_at:new Date().toISOString()};
 vm.runInNewContext(fs.readFileSync(require.resolve('../src/app.js'),'utf8'),{window,document,location:{hash:'',href:'http://localhost'},BriefCore:C,BriefStore:{cloud:false,list:async()=>[project]},URLSearchParams,Intl,Date,setTimeout,clearTimeout});
 await new Promise(resolve=>setImmediate(resolve));
 assert.match(roots.app.innerHTML,/Workspace proyek/);assert.match(roots.app.innerHTML,/Client &lt;script&gt;/);assert.doesNotMatch(roots.app.innerHTML,/Client <script>/);assert.match(roots.app.innerHTML,/data-action="new"/);
});
