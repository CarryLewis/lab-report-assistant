'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
function node(tag,cls,text){return {tag,cls,text:text||'',children:[],append(...items){this.children.push(...items);},replaceChildren(){this.children=[];}};}
const host=node('div'),r={reviews:{},analysis:{findings:[],review_verification:{held:1},held_findings:[{title:'Unverified count',rationale:'Candidate',evidence_verification:{reasons:['unsupported_feedback_numbers']}}]},assignment:{rubric:{criteria:[]}}};
const before=JSON.stringify(r),ctx=vm.createContext({state:{report:r},$:id=>id==='findings'?host:null,node,uiT:x=>x});
const src=fs.readFileSync('teacher-live.js','utf8');vm.runInContext(src.slice(src.indexOf('function renderFindings(){'),src.indexOf('\nasync function reveal(',src.indexOf('function renderFindings(){'))),ctx);ctx.renderFindings();
const flat=n=>[n,...n.children.flatMap(flat)];assert.ok(flat(host).some(n=>n.tag==='details'&&n.cls==='review-held'));assert.ok(flat(host).some(n=>n.text.includes('未加入学生反馈')));assert.ok(flat(host).some(n=>n.text.includes('未获原文支持的数值')));assert.ok(!flat(host).some(n=>n.tag==='textarea'));assert.equal(JSON.stringify(r),before);
console.log('Held factual candidates are visible, clearly excluded from student feedback, and cannot change teacher records.');
