'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const source=fs.readFileSync('teacher-live.js','utf8');
const code=source.slice(source.indexOf('async function regenerateOutline'),source.indexOf('function refreshOutlineSourceMetadata'));
(async()=>{
 const calls=[],events=[],state={busy:false,saving:false,navigating:false,dirty:true,report:{id:'fictional',revision:1}};
 let fail=false;
 const ctx=vm.createContext({state,save:async action=>{events.push('save:'+action);state.dirty=false;},api:async(path,body)=>{calls.push({path,body});events.push(path);if(fail)throw Error('offline');return body?{id:'fictional',revision:8,navigation_job:{state:'queued'},scores:{criterion:23},reviews:{'1':'accepted'}}:{id:'fictional',revision:7};},renderReport:r=>{state.report=r;},message(){},uiT:s=>s});
 vm.runInContext(code,ctx);await ctx.regenerateOutline();
 assert.equal(events[0],'save:save');assert.equal(calls[1].path,'reports/fictional/regenerate-outline');assert.deepEqual(Object.keys(calls[1].body),['revision']);assert.equal(calls[1].body.revision,7);assert.equal(state.report.scores.criterion,23);assert.equal(state.report.reviews['1'],'accepted');assert.equal(state.busy,false);
 const count=calls.length;await ctx.regenerateOutline();assert.equal(calls.length,count,'Queued work cannot be billed twice by another click');
 state.report.navigation_job=null;fail=true;await assert.rejects(ctx.regenerateOutline(),/offline/);assert.equal(state.busy,false,'A failed request must release the UI');
 assert.ok(!calls.some(c=>c.path.endsWith('/analyze')),'Regeneration must never call the grading endpoint');
 console.log('Navigation-only UI endpoint, saved edits, latest revision, duplicate-click guard and error recovery passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
