'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('teacher-live.js','utf8');
function element(tag,cls,text){return {tag,cls,textContent:text??'',children:[],dataset:{},attributes:{},style:{setProperty(){}},value:'',append(...items){this.children.push(...items);},replaceChildren(...items){this.children=items;},setAttribute(k,v){this.attributes[k]=v;},removeAttribute(k){delete this.attributes[k];},querySelectorAll(){return [];}};}
const walk=n=>[n,...n.children.flatMap(walk)];
for(const locale of ['zh-CN','en']){
 const report={id:'fixture',filename:'fictional.docx',scores:{methods:20},reviews:{'1':'accepted'},annotations:[{id:'a1',note:'Keep'}],suggestion_edits:{'1':'Keep confirmed feedback'},paragraphs:[
  {id:'p1',text:'Introduction'},{id:'p2',text:'First background paragraph.'},{id:'p3',text:'Second background paragraph.'},
  {id:'p4',text:'Method'},{id:'p5',text:'Procedure paragraph.'},{id:'p6',text:'Result'},
  {id:'p7',text:'Data label'},{id:'p8',text:'987654'},
 ],analysis:{outline:[],claims:[{title:'Existing point',paragraph_ids:['p2']}],findings:[]}};
 const original=JSON.stringify(report),nodes={},locations=[];
 const table={querySelectorAll:()=>['p7','p8'].map(id=>({dataset:{paragraphId:id},closest:()=>table}))};
 const document={querySelectorAll:()=>[table]};nodes.originalFrame={contentDocument:document};
 const ctx=vm.createContext({window:{},state:{report,map:'outline'},$:id=>nodes[id]??=element('div'),node:element,reveal:async(...args)=>locations.push(args),dirty(){},download(){},message(){},safeAction:fn=>fn});
 vm.runInContext(fs.readFileSync('i18n-en.js','utf8'),ctx);
 ctx.uiT=value=>locale==='en'?(ctx.LabwiseEnglish[value]??value):value;
 vm.runInContext(source.split('/* BEGIN DOCUMENT OUTLINE */')[1].split('/* END DOCUMENT OUTLINE */')[0],ctx);ctx.LabwiseOutline=ctx.window.LabwiseOutline;
 vm.runInContext(source.slice(source.indexOf('/* BEGIN SOURCE OUTLINE VIEW */'),source.indexOf("$('closeOutlineExport').onclick")),ctx);
 ctx.renderMap();ctx.refreshOutlineSourceMetadata();
 const links=()=>walk(nodes.map).filter(n=>n.cls==='outline-link');
 assert.ok(links().some(n=>n.dataset.outlineKey==='outline:p2'));assert.ok(links().some(n=>n.dataset.outlineKey==='outline:p3'));
 assert.ok(!links().some(n=>n.dataset.outlineKey==='outline:p8'),'Source table detail starts collapsed');
 const status=walk(nodes.map).find(n=>n.tag==='summary');assert.match(status.textContent,/8 \/ 8/);
 const tableLink=links().find(n=>n.dataset.outlineKey.startsWith('table:'));assert.ok(tableLink);
 nodes.expandOutline.onclick();assert.ok(links().some(n=>n.dataset.outlineKey==='outline:p8'));
 const sourceLink=links().find(n=>n.dataset.outlineKey==='outline:p3');sourceLink.onclick();assert.equal(locations.at(-1)[0],'p3');assert.equal(locations.at(-1)[1],'Second background paragraph.');
 nodes.outlineSearch.value='987654';nodes.outlineSearch.oninput();assert.ok(links().some(n=>n.dataset.outlineKey==='outline:p8'),'Search exposes a matching cell inside a collapsed table');
 nodes.outlineSearch.value='';nodes.outlineSearch.oninput();ctx.state.map='claims';ctx.renderMap();
 assert.ok(links().some(n=>n.textContent==='Existing point'));assert.ok(!links().some(n=>n.dataset.outlineKey==='outline:p3'));
 assert.equal(JSON.stringify(report),original,'Rendering, expanding, searching, selecting and filtering must retain all teacher fields');
 if(locale==='en'){
  assert.match(status.textContent,/Source navigation complete/);
  assert.ok(!/[\u3400-\u9fff]/.test(walk(nodes.map).map(n=>n.textContent).join(' ')),'Built-in navigation UI is translated without translating the source');
 }
 // Rendering a Chinese summary must retain its independent original-text evidence link.
 report.source_sha256='fixture-source';
 report.teacher_maps={outline:[{title:'Introduction',paragraph_ids:['p1','p2','p3'],paragraph_summaries:[{schema_version:'zh-paragraph-summary-v1',paragraph_id:'p2',section_id:'p1',source_sha256:report.source_sha256,source_text:report.paragraphs[1].text,core_summary:'说明研究背景。',section_role:'为引言建立研究情境。',quote:'background paragraph.'}]}]};
 const withSummaries=JSON.stringify(report);ctx.state.map='outline';ctx.renderMap();
 const summarized=links().find(n=>n.dataset.outlineKey==='outline:p2');assert.ok(summarized.textContent.includes('说明研究背景。'));
 assert.ok(summarized.children.some(n=>n.textContent.includes('为引言建立研究情境。')));
 summarized.onclick();assert.equal(locations.at(-1)[0],'p2');assert.equal(locations.at(-1)[1],'background paragraph.');
 const pending=links().find(n=>n.dataset.outlineKey==='outline:p3');assert.ok(!pending.textContent.includes('Second background paragraph.'));
 nodes.outlineSearch.value='研究情境';nodes.outlineSearch.oninput();assert.ok(links().some(n=>n.dataset.outlineKey==='outline:p2'));
 assert.equal(JSON.stringify(report),withSummaries);
 console.log(locale+' outline rendering, table expansion, source links, search, claim filter and state preservation passed.');
}
