const {test}=require('node:test');
const assert=require('node:assert/strict');
const c=require('../src/core.js');
test('empty answers block approval',()=>assert.equal(c.blockers({}).length,10));
test('required context and deferred answers block approval',()=>{assert.equal(c.validAnswer(c.QUESTIONS[0],{choice:0,note:'abc'}),false); assert.equal(c.validAnswer(c.QUESTIONS[3],{choice:0,defer:true}),false);});
test('valid interview unlocks approval and preserves notes',()=>{const a=Object.fromEntries(c.QUESTIONS.map(q=>[q.id,{choice:0,note:'catatan lengkap untuk desain',defer:false}]));assert.equal(c.complete(a),10);assert.equal(c.buildBrief(a)[0].note,a.goal.note);});
test('no score until all ratings supplied; hard requirement can block',()=>{assert.equal(c.scoreMatch({},'pass').score,null);const r=Object.fromEntries(c.RUBRIC.map(q=>[q[0],{value:4}])); assert.equal(c.scoreMatch(r,'pass').score,80);assert.equal(c.scoreMatch(r,'fail').eligible,false);});
