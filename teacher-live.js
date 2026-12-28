'use strict';
/* Localize application copy only; imported content is passed through unchanged. */
var uiT=globalThis.LabwiseI18n?.t||((text,...values)=>typeof text==='string'?text:text.reduce((s,part,i)=>s+part+(i<values.length?values[i]:''),''));
/* BEGIN DOCUMENT OUTLINE */
/* Navigation is rebuilt from source anchors; reviewing a report never rewrites teacher work. */
(function(root){'use strict';
const version='source-outline-v3-zh';
function heading(paragraph){
 const text=(paragraph.text||'').trim();
 if(text.length>150||!text||/^[+\-\d\s.,%]+$/.test(text)||paragraph.object_only||paragraph.visual_only)return null;
 const numbered=text.match(/^(\d+(?:\.\d+)*)(?:\.\s*|\s+)(\S.*)$/);
 if(numbered&&text.length<110&&!/[;?!。；]$/.test(text)&&!/^\d+\s+(?:minutes?|hours?|species|samples?|points?)\b/i.test(text))return {title:text,level:Math.min(5,numbered[1].split('.').length)};
 if(paragraph.heading||/^(abstract|introduction|background|aims?|objectives?|materials(?:\s*(?:and|&)\s*methods?)?|methods?|results?|discussion|conclusions?|references?|reference\s+list|bibliography|literature review|research questions?|research design|methodology|findings|recommendations|reflection|action plan|counterarguments?|引言|绪论|摘要|材料与方法|实验方法|试验方法|方法|结果|文献综述|研究问题|研究设计|研究方法|研究发现|讨论|结论|参考文献|反思|行动计划|appendi(?:x|ces))\s*[:：]?$/i.test(text))return {title:text,level:1};
 return null;
}
const excerpt=text=>{const clean=String(text||'').replace(/\s+/g,' ').trim();return clean.length>100?clean.slice(0,100)+'…':clean;};
function ordered(nodes){return [...nodes.filter(n=>n.kind==='claim'),...nodes.filter(n=>n.kind!=='claim').sort((a,b)=>a.start-b.start)];}
function sourceKind(p,owner,metadata){
 if(metadata.tableByParagraph?.[p.id]||p.table_id)return 'table_cell';
 if(p.object_only||p.visual_only)return 'object';
 if(/^[\s(（]*(?:fig(?:ure)?\.?|table|图|表)\s*\d+[a-z]?[\s)）.:：]*$/i.test(p.text.trim()))return 'caption';
 if(owner&&/^(references?|reference\s+list|bibliography|参考文献)\s*[:：]?$/i.test(owner.quote.trim()))return 'reference';
 return 'paragraph';
}
// Chinese comprehension drafts are stored with navigation data, never in grading fields.
function readSummaries(report){
 const paragraphs=new Map((report.paragraphs||[]).map(p=>[p.id,p]));
 const teacher=(report.teacher_maps?.outline||[]).flatMap(entry=>Array.isArray(entry.paragraph_summaries)?entry.paragraph_summaries:[]);
 const raw=report.navigation_analysis?.paragraph_summaries??(teacher.length?teacher:report.analysis?.paragraph_summaries||[]);
 const summaries=new Map(),invalid=[],seen=new Set();
 if(!Array.isArray(raw))return {summaries,invalid:[{paragraph_id:'(schema)',reason:'invalid_list'}]};
 if(report.navigation_analysis?.semantic_check?.state==='partial')invalid.push({paragraph_id:'(quality)',reason:'semantic_validation_incomplete'});
 if(report.navigation_analysis?.table_context_check?.state==='partial')invalid.push({paragraph_id:'(context)',reason:'context_validation_incomplete'});
 for(const record of raw){
  const id=record?.paragraph_id,p=paragraphs.get(id);let reason=null;
  if(!record||record.schema_version!=='zh-paragraph-summary-v1'||!p)reason='invalid_schema_or_anchor';
  else if(seen.has(id))reason='duplicate_summary';
  else if(!report.source_sha256||record.source_sha256!==report.source_sha256||record.source_text!==p.text)reason='source_changed';
  else if(!paragraphs.has(record.section_id))reason='invalid_section';
  else if(typeof record.core_summary!=='string'||!record.core_summary.trim()||record.core_summary.length>280||!/[\u3400-\u9fff]/.test(record.core_summary))reason='missing_chinese_core';
  else if(typeof record.section_role!=='string'||!record.section_role.trim()||record.section_role.length>240||!/[\u3400-\u9fff]/.test(record.section_role))reason='missing_chinese_role';
  else if(typeof record.quote!=='string'||!record.quote||record.quote.length>2000||!p.text.includes(record.quote))reason='unlocated_evidence';
  else if(record.source_evidence!==undefined&&(record.source_evidence?.version!=='source-evidence-v1'||record.source_evidence.offset_unit!=='unicode_codepoint'||record.source_evidence.paragraph_id!==id||!Number.isInteger(record.source_evidence.start)||!Number.isInteger(record.source_evidence.end)||record.source_evidence.start<0||record.source_evidence.end>[...p.text].length||record.source_evidence.end<=record.source_evidence.start||[...p.text].slice(record.source_evidence.start,record.source_evidence.end).join('')!==record.quote))reason='unlocated_source_selection';
  else if(record.semantic_validation!==undefined&&(!['source-claims-statistics-v1','source-claims-statistics-v2'].includes(record.semantic_validation?.version)||record.semantic_validation?.state!=='passed'))reason='unvalidated_semantics';
  else if(record.table_semantics!==undefined&&(!['source-claims-statistics-v1','source-claims-statistics-v2'].includes(record.table_semantics?.version)||record.table_semantics?.state!=='passed'||!Array.isArray(record.table_semantics.evidence)||record.table_semantics.evidence.some(e=>{const source=paragraphs.get(e?.paragraph_id);return !source||e.source_text!==source.text||typeof e.quote!=='string'||!e.quote||!source.text.includes(e.quote);})))reason='unvalidated_table_semantics';
  else if(record.context_evidence!==undefined&&(!Array.isArray(record.context_evidence)||!record.context_evidence.length||record.context_evidence.some(e=>{const source=paragraphs.get(e?.paragraph_id);return !source||typeof e.quote!=='string'||!e.quote.trim()||!source.text.includes(e.quote)||(e.source_text!==undefined&&e.source_text!==source.text);})))reason='unlocated_context_evidence';
  seen.add(id);
  if(reason){invalid.push({paragraph_id:id||'(missing)',reason});summaries.delete(id);}
  else if(!invalid.some(item=>item.paragraph_id===id))summaries.set(id,record);
 }
 return {summaries,invalid};
}
function audit(report,tree){
 const paragraphs=report.paragraphs||[],expected=new Set(paragraphs.map(p=>p.id)),covered=new Map(),invalid=[],modelRefs=[];
 const record=id=>{if(!expected.has(id))invalid.push(id);else covered.set(id,(covered.get(id)||0)+1);};
 tree.paragraph_ids.forEach(record);
 const sourceNodes=[];function visit(nodes){for(const n of nodes){if(n.source){sourceNodes.push(n);n.paragraph_ids.forEach(record);}if(n.children)visit(n.children);}}visit(tree.children);
 const missing=paragraphs.filter(p=>!covered.has(p.id)).map(p=>p.id),duplicates=[...covered].filter(([,count])=>count>1).map(([id])=>id);
 const expectedHeadings=paragraphs.filter(p=>p.id!==tree.paragraph_ids[0]&&heading(p)&&!tree.tableByParagraph?.[p.id]&&!p.table_id).map(p=>p.id);
 const headingIDs=new Set(sourceNodes.filter(n=>n.kind==='heading').flatMap(n=>n.paragraph_ids));
 const missingHeadings=expectedHeadings.filter(id=>!headingIDs.has(id));
 const kinds={paragraph:[],reference:[],table_cell:[],caption:[],object:[]};
 for(const p of paragraphs){if(tree.paragraph_ids.includes(p.id)||expectedHeadings.includes(p.id))continue;const n=sourceNodes.find(n=>n.paragraph_ids.includes(p.id));const kind=tree.sourceKinds[p.id]||'paragraph';kinds[kind].push({id:p.id,covered:!!n});}
 for(const entries of [report.teacher_maps?.outline??report.navigation_analysis?.outline??report.analysis?.outline??[],report.teacher_maps?.claims??report.analysis?.claims??[]]){
  for(const entry of entries){if(!Array.isArray(entry.paragraph_ids)||!entry.paragraph_ids.length)modelRefs.push('(empty)');else for(const id of entry.paragraph_ids)if(!expected.has(id))modelRefs.push(id);}
 }
 const objects=report.word_source?.objects||[],objectIDs=new Set([...objects.map(o=>o.id),...paragraphs.flatMap(p=>p.object_ids||[])]);
 const representedObjects=new Set(paragraphs.filter(p=>covered.has(p.id)).flatMap(p=>p.object_ids||[]));
 for(const o of objects)if(covered.has(o.paragraph_id))representedObjects.add(o.id);
 const missingObjects=[...objectIDs].filter(id=>!representedObjects.has(id));
 const unreadable=paragraphs.filter(p=>p.visual_only).map(p=>p.id);
 const summaryNodes=sourceNodes.filter(n=>n.kind==='paragraph');
 const summaryIDs=paragraphs.filter(p=>!tree.paragraph_ids.includes(p.id)&&!expectedHeadings.includes(p.id)).map(p=>p.id);
 const summarized=new Set(summaryNodes.filter(n=>n.summary&&n.section_role&&n.summary_status==='ready').map(n=>n.paragraph_ids[0]));
 const summaryMissing=summaryIDs.filter(id=>!summarized.has(id));
 const body=summaryIDs.filter(id=>tree.sourceKinds[id]==='paragraph');
 return {version,state:expected.size&&missing.length===0&&missingHeadings.length===0&&duplicates.length===0&&invalid.length===0&&modelRefs.length===0&&missingObjects.length===0&&unreadable.length===0?'complete':'partial',
  total:expected.size,covered:covered.size,missing,duplicates,invalid,invalid_model_refs:[...new Set(modelRefs)],unreadable,
  headings:{total:expectedHeadings.length,covered:expectedHeadings.length-missingHeadings.length,missing:missingHeadings},
  objects:{total:objectIDs.size,covered:objectIDs.size-missingObjects.length,missing:missingObjects},
  summaries:{state:summaryIDs.length&&summaryMissing.length===0&&!tree.summary_invalid.length?'complete':'partial',total:summaryIDs.length,covered:summaryIDs.filter(id=>summarized.has(id)).length,missing:summaryMissing,invalid:tree.summary_invalid,body:{total:body.length,covered:body.filter(id=>summarized.has(id)).length}},
  categories:Object.fromEntries(Object.entries(kinds).map(([kind,items])=>[kind,{total:items.length,covered:items.filter(p=>p.covered).length}]))};
}
function build(report,metadata={}){
 metadata={...metadata,tableByParagraph:{...(report.navigation_analysis?.source_metadata?.tableByParagraph||{}),...(metadata.tableByParagraph||{})}};
 const paragraphs=report.paragraphs||[],index=new Map(paragraphs.map((p,i)=>[p.id,i]));
 const tableByParagraph=metadata.tableByParagraph||{},summaryData=readSummaries(report);
 const aiOutline=report.teacher_maps?.outline??report.navigation_analysis?.outline??report.analysis?.outline??[],aiClaims=report.teacher_maps?.claims??report.analysis?.claims??[];
 const nodes=[];
 for(let i=0;i<paragraphs.length;i++){const p=paragraphs[i],h=heading(p);if(h&&!tableByParagraph[p.id]&&!p.table_id)nodes.push({...h,start:i,paragraph_ids:[p.id],quote:p.text,page:p.page,kind:'heading',source:true,type:/^(references?|reference\s+list|bibliography|参考文献)\s*[:：]?$/i.test(p.text.trim())?'reference_section':h.level>1?'subsection_heading':'section_heading',classification_source:p.heading?'explicit':'rule_inferred',confidence:p.heading?'explicit':'uncalibrated',evidence:[p.heading?'source_heading_flag':'standalone_heading_pattern'],rule_version:version,source_anchor:p.anchor,children:[]});}
 const before=paragraphs.slice(0,nodes[0]?.start||0),titleParagraph=before.find(p=>p.text.length>25&&!p.object_only&&!p.visual_only&&!tableByParagraph[p.id]);
 // Native section boundaries stay authoritative. Model groups may fill gaps inside them.
 const native=[...nodes];for(let i=0;i<native.length;i++)native[i].end=native.slice(i+1).find(n=>n.level<=native[i].level)?.start??paragraphs.length;
 const starts=new Set(nodes.map(n=>n.start));
 for(const entry of aiOutline){
  const refs=entry.paragraph_ids;if(!Array.isArray(refs)||!refs.length||refs.some(id=>!index.has(id)))continue;
  const start=Math.min(...refs.map(id=>index.get(id)));
  const firstID=paragraphs[start].id;
  if(starts.has(start)||firstID===titleParagraph?.id||tableByParagraph[firstID]||paragraphs[start].object_only)continue;
  // A spanning model summary must never swallow an existing source heading.
  if(native.some(n=>n.start>start&&refs.some(id=>index.get(id)>=n.start)))continue;
  const owner=native.filter(n=>start>=n.start&&refs.every(id=>index.get(id)<n.end)).sort((a,b)=>b.level-a.level)[0];
  nodes.push({title:entry.title,level:owner?owner.level+1:1,start,paragraph_ids:[firstID],quote:paragraphs[start].text,kind:'heading',source:false,model_group:true,type:'unknown',classification_source:'ai_inferred',confidence:'unverified',review_status:'needs_review',model_version:report.analysis?.model,rule_version:version,evidence:['saved_outline_paragraph_ids'],children:[]});starts.add(start);
 }
 nodes.sort((a,b)=>a.start-b.start);
 if(!nodes.length&&paragraphs.length)nodes.push({title:'正文',level:1,start:0,paragraph_ids:[paragraphs[0].id],quote:paragraphs[0].text,kind:'heading',source:false,model_group:true,type:'unknown',classification_source:'ai_inferred',confidence:'unverified',review_status:'needs_review',model_version:report.analysis?.model,rule_version:version,evidence:['saved_outline_paragraph_ids'],children:[]});
 for(let i=0;i<nodes.length;i++){
  const n=nodes[i];n.key='outline:'+n.paragraph_ids.join(',');
  const ai=aiOutline.find(e=>e.paragraph_ids?.[0]===n.paragraph_ids[0]);
  n.title=report.map_edits?.[n.key]??(ai&&report.map_edits?.['outline:'+ai.paragraph_ids.join(',')])??n.title;
  n.end=nodes.slice(i+1).find(next=>next.level<=n.level)?.start??paragraphs.length;
 }
 const tree={version,title:titleParagraph?.text||report.filename||'文章框架',paragraph_ids:titleParagraph?[titleParagraph.id]:[],children:[],sections:nodes.filter(n=>n.source).length,groups:nodes.filter(n=>!n.source).length,claims:0,paragraphs:0,sourceKinds:{},tableByParagraph,summary_invalid:[...summaryData.invalid]};
 const stack=[];for(const n of nodes){while(stack.length&&stack.at(-1).level>=n.level)stack.pop();(stack.at(-1)?.children||tree.children).push(n);stack.push(n);}
 const ownerAt=positions=>nodes.filter(n=>positions.every(pos=>pos>=n.start&&pos<n.end)).sort((a,b)=>b.level-a.level)[0];
 const nativeIDs=new Set(nodes.filter(n=>n.source).flatMap(n=>n.paragraph_ids)),tables=new Map(),ordinals=new Map();
 for(let i=0;i<paragraphs.length;i++){
  const p=paragraphs[i];if(nativeIDs.has(p.id)||p.id===titleParagraph?.id)continue;
  const owner=ownerAt([i]),nativeOwner=native.filter(n=>i>=n.start&&i<n.end).sort((a,b)=>b.level-a.level)[0];
  const category=sourceKind(p,nativeOwner,metadata);tree.sourceKinds[p.id]=category;
  const groupID=tableByParagraph[p.id]||p.table_id,ordinalKey=(groupID||nativeOwner?.start||'root')+':'+category;
  const ordinal=(ordinals.get(ordinalKey)||0)+1;ordinals.set(ordinalKey,ordinal);
  const key='outline:'+p.id,leaf={title:report.map_edits?.[key]??excerpt(p.text),key,kind:'paragraph',category,ordinal,start:i,source:true,type:({paragraph:'body_paragraph',reference:'reference_entry',table_cell:'body_paragraph',object:'figure',caption:/^\s*[(（]?table|^\s*[(（]?表/i.test(p.text)?'table_caption':'figure_caption'})[category],classification_source:'explicit',confidence:'source_excerpt',rule_version:version,evidence:['exact_source_excerpt'],source_anchor:p.anchor,paragraph_ids:[p.id],quote:p.object_only?'':p.text.slice(0,180),page:p.page,children:[]};
  const record=summaryData.summaries.get(p.id);
  if(record){
   if(record.section_id!==nativeOwner?.paragraph_ids[0]&&!(native.length===0&&record.section_id===paragraphs[0]?.id))tree.summary_invalid.push({paragraph_id:p.id,reason:'section_changed'});
   else {leaf.title=report.map_edits?.[key]??record.core_summary;leaf.summary=record.core_summary;leaf.section_role=record.section_role;leaf.summary_status='ready';leaf.quote=record.quote;leaf.summary_provenance={generator:record.generator,generated_at:record.generated_at,review_status:'draft',schema_version:record.schema_version};}
  }
  let target=owner?.children||tree.children;
  if(groupID){
   // Split a table only if a section boundary intervenes; retain every source cell anchor.
   const tableKey=groupID+':'+(owner?.start??'root');let table=tables.get(tableKey);
   if(!table){table={title:String(groupID),key:'table:'+tableKey,kind:'table',start:i,paragraph_ids:[],quote:'',children:[]};tables.set(tableKey,table);target.push(table);}
   table.paragraph_ids.push(p.id);target=table.children;
  }
  target.push(leaf);tree.paragraphs++;
 }
 for(const entry of aiClaims){
  const refs=entry.paragraph_ids;if(!Array.isArray(refs)||!refs.length||refs.some(id=>!index.has(id)))continue;
  const owner=ownerAt(refs.map(id=>index.get(id))),key='claims:'+refs.join(',');
  const point={...entry,title:report.map_edits?.[key]??entry.title,key,kind:'claim',paragraph_ids:[...refs],quote:entry.quote||paragraphs[index.get(refs[0])].text.slice(0,180),page:entry.page||paragraphs[index.get(refs[0])].page,children:[]};
  (owner?.children||tree.children).push(point);tree.claims++;
 }
 for(const id of summaryData.summaries.keys())if(nativeIDs.has(id)||id===titleParagraph?.id)tree.summary_invalid.push({paragraph_id:id,reason:'not_a_paragraph'});
 tree.coverage=audit(report,tree);return tree;
}
function tableMetadata(document){
 const tableByParagraph={};let i=0;
 for(const table of document.querySelectorAll('table')){i++;for(const p of table.querySelectorAll('[data-paragraph-id]'))if(p.closest('table')===table)tableByParagraph[p.dataset.paragraphId]='t'+i;}
 return {tableByParagraph};
}
function markdown(tree){
 const clean=value=>String(value).replace(/[\r\n]+/g,' ').replace(/([\\`*_\[\]<>])/g,'\\$1');const lines=['# '+clean(tree.title),''];
 function walk(nodes,depth){for(const n of ordered(nodes)){
  if(n.kind==='heading'){lines.push('','#'.repeat(Math.min(6,depth))+' '+clean(n.title));walk(n.children,depth+1);}
  else if(n.kind==='table'){lines.push('- '+clean(n.title));for(const cell of n.children){lines.push('  - '+clean(cell.title));if(cell.section_role)lines.push('    - 段落作用：'+clean(cell.section_role));}}
  else {lines.push('- '+clean(n.title));if(n.section_role)lines.push('  - 段落作用：'+clean(n.section_role));}
 }}walk(tree.children,2);return lines.join('\n').trim()+'\n';
}
const api={version,build,markdown,heading,audit,ordered,tableMetadata,readSummaries};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.LabwiseOutline=api;
})(typeof window!=='undefined'?window:globalThis);
/* END DOCUMENT OUTLINE */
const $=id=>document.getElementById(id);
const state={bootstrap:null,report:null,map:'outline',dirty:false,busy:false,section:'home'};
const gradingNames={not_started:uiT('未开始'),in_progress:uiT('批改中'),completed:uiT('已完成')};
const statusNames={parsed:uiT('待处理'),queued:uiT('排队中'),waiting_key:uiT('等待连接'),analyzing:uiT('处理中'),ready:uiT('可评阅'),failed:uiT('处理失败')};
function node(tag,cls,content){const n=document.createElement(tag);if(cls)n.className=cls;if(content!==undefined)n.textContent=content;return n;}
let messageTimer;
function message(msg,error=false){
 if(error&&window.LabwiseSupport){window.LabwiseSupport.showError(msg);return;}
 $('message').textContent=msg;$('message').classList.toggle('error',error);$('message').hidden=false;clearTimeout(messageTimer);
 if(!error)messageTimer=setTimeout(()=>$('message').hidden=true,5000);
}
async function api(path,body){
 const failure=msg=>{const error=Error(msg);error.supportContext=path==='reports'||path==='rubric-import'?'import':path.includes('export')?'export':/\/(save|confirm|decide-finding|reopen-finding)$/.test(path)?'save':/\/(source|word-view|visual-preview)$/.test(path)?'preview':path.includes('analysis')?'analysis':['settings','connection'].includes(path)?'settings':'operation';return error;};
 let res;try{res=await fetch('/api/pilot/'+path,{method:body===undefined?'GET':'POST',headers:body===undefined?{}:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});}catch{throw failure(uiT('暂时无法连接本机应用。请确认应用仍在运行，再重试；当前输入尚未保存。'));}
 let data;try{data=await res.json();}catch{throw failure(uiT('应用返回了无法读取的结果，请重试；当前输入会保留。'));}
 if(!res.ok)throw failure(data.error||uiT('请求失败，请重试。'));return data;
}
function protectChange(){if(state.navigating||state.uploading||state.saving||assignmentEditor.loading||assignmentEditor.saving){message(uiT('正在保存或读取评分标准，请稍候。'));return false;}return !(state.dirty||assignmentEditor.dirty)||window.confirm(uiT('还有未保存的修改，确定离开吗？'));}
const teacherViews=[{name:'home',id:'dashboardHome'},{name:'assignments',id:'assignmentSettings'},{name:'standards',id:'standardsSettings'},{name:'analytics',id:'analyticsSettings'},{name:'settings',id:'settingsSettings'}];
function page(name){
  if(name==='reports')name='home';const review=name==='workspace';
  document.body.classList.toggle('review-active',review);
  $('entryPage').classList.toggle('hidden',review);$('liveReview').hidden=!review;
  for(const v of teacherViews)$(v.id).hidden=review||v.name!==name;
  state.section=review?'workspace':name;
  document.querySelectorAll('.nav-item').forEach((b,i)=>{const active=teacherViews[i].name===name;b.classList.toggle('active',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
  $('homeNav').classList.toggle('hidden',!review);$('workspaceStatus').classList.toggle('hidden',!review);
  const hash=review?'#review='+encodeURIComponent(state.report.id):name==='home'?'#':'#'+name;
  if(location.hash!==hash)history.pushState(null,'',hash);
  closeTeacherNavigation();window.scrollTo(0,0);
}
function dirty(){state.dirty=true;$('draftState').textContent=uiT('有未保存修改');$('export').disabled=true;}
function safeAction(fn,context='operation'){return async()=>{try{await fn();}catch(e){if(window.LabwiseSupport)window.LabwiseSupport.showError(e.message,fn,e.supportContext||context);else message(e.message,true);}};}
function renderConnectionSettings(settings){
  const connected=Boolean(settings.has_key),managed=settings.key_source==='environment';
  const test=settings.connection_test,passed=connected&&test?.state==='passed'&&test.model===settings.model;
  $('connectionSummary').classList.toggle('connected',passed);
  $('connectionBadge').textContent=!connected?uiT('未配置'):passed?uiT('分析测试通过'):test?.state==='failed'?uiT('分析测试失败'):uiT('待测试');
  $('keyState').textContent=!connected?uiT('尚未配置访问密钥'):passed?uiT('当前配置已通过一次分析测试'):uiT('密钥已保存，请测试当前模型');
  $('apiTestResult').textContent=test?`${test.model} · ${test.state==='passed'?uiT('当次分析测试通过'):uiT('当次分析测试失败')} · ${new Date(test.checked_at).toLocaleString(globalThis.LabwiseI18n?.locale==='en'?'en-GB':'zh-CN')}`:uiT('尚未完成当前配置的分析测试。');
  $('apiKeyEditor').hidden=connected;$('connectActions').hidden=connected;$('connectedActions').hidden=!connected;
  $('cancelKeyChange').hidden=true;$('testAnalysis').disabled=false;$('testConnection').disabled=false;$('apiKey').required=!connected;$('apiKey').value='';
  $('clearKey').disabled=managed;$('clearKey').title=managed?uiT('部署环境提供的密钥需由部署者移除。'):'';
}
async function refresh(){
  state.bootstrap=await api('bootstrap');const data=state.bootstrap;
  const selected=$('assignmentSelect').value;$('assignmentSelect').replaceChildren();
  data.assignments.forEach(a=>{const o=node('option',null,a.title+uiT(' · 第 ')+a.revision+uiT(' 版'));o.value=a.id;$('assignmentSelect').append(o);});
  if(data.assignments.some(a=>a.id===selected))$('assignmentSelect').value=selected;
  assignmentInfo();$('upload').disabled=!data.assignments.length;
  $('model').value=data.settings.model;renderConnectionSettings(data.settings);
  $('evaluationLanguage').value=data.settings.evaluation_language||'zh-CN';
  renderAssignmentLibrary(data.assignments);drawReportList();renderMetrics();applyPreferences();renderReviewSequence();window.LabwiseSupport?.renderStart();
}
// Keep branch expansion and keyboard focus stable during automatic status polling.
const reportGroupOpen=new Map();
let reportListSignature='';
function drawReportList(){
  const query=$('reportSearch').value.trim().toLowerCase(),filter=$('reportFilter').value;
  const reports=(state.bootstrap?.reports||[]).filter(r=>!r.sample);
  const assignments=state.bootstrap?.assignments||[];
  const signature=JSON.stringify([query,filter,reports,assignments.map(a=>[a.id,a.title,a.type])]);
  if(signature===reportListSignature)return;
  reportListSignature=signature;
  const groups=new Map(assignments.map(a=>[a.id,{id:a.id,title:a.title,reports:[]}]));
  for(const r of reports){
    const key=r.assignment_id||'legacy:'+r.assignment_title;
    if(!groups.has(key))groups.set(key,{id:key,title:r.assignment_title||uiT('未命名作业题'),reports:[]});
    groups.get(key).reports.push(r);
  }
  const list=$('reportList');list.replaceChildren();
  const overview=node('div','assignment-review-overview');
  overview.append(node('strong',null,groups.size+uiT(' 个作业题')),node('span',null,uiT('共 ')+reports.length+uiT(' 份作业 · 已确认评分计为已批改')));
  list.append(overview);
  let visible=0;
  for(const group of groups.values()){
    const titleMatch=group.title.toLowerCase().includes(query);
    const matches=group.reports.filter(r=>(!query||titleMatch||(r.filename+' '+(r.student_alias||'')).toLowerCase().includes(query))&&(filter==='all'||(filter==='confirmed'?r.confirmed:filter==='pending'?!r.confirmed:r.grading_state===filter)));
    if((query||filter!=='all')&&!matches.length&&!(filter==='all'&&titleMatch))continue;
    visible++;
    const done=group.reports.filter(r=>r.confirmed).length,total=group.reports.length;
    const drafts=group.reports.filter(r=>!r.confirmed&&r.grading_state==='in_progress');
    const checkpoint=[...drafts].sort((a,b)=>((b.review_progress||{}).last_opened||'').localeCompare((a.review_progress||{}).last_opened||''))[0];
    const task=node('div','assignment-review-task');
    const branch=node('details','assignment-review-group');branch.dataset.assignmentId=group.id;
    branch.open=reportGroupOpen.get(group.id)??false;
    branch.ontoggle=()=>{reportGroupOpen.set(group.id,branch.open);branch.querySelector('.assignment-review-toggle').textContent=branch.open?uiT('收起作业'):uiT('查看作业');};
    const summary=node('summary','assignment-review-summary');
    const heading=node('div','assignment-review-heading');heading.append(node('span','assignment-review-label',uiT('作业题')),node('h3',null,group.title));
    const counts=node('div','assignment-review-counts');
    counts.append(node('span',null,uiT('共 ')+total+uiT(' 份')),node('span','graded-count',uiT('已批改 ')+done),node('span','pending-count',uiT('未批改 ')+(total-done)));
    if(drafts.length)counts.append(node('span','in-progress-count',uiT('批改中 ')+drafts.length));
    heading.append(counts);
    if(checkpoint)heading.append(node('p','assignment-resume-hint',uiT('上次停在：')+checkpoint.filename));
    const progress=node('div','assignment-review-progress');
    progress.setAttribute('role','progressbar');progress.setAttribute('aria-label',group.title+uiT('批改进度'));progress.setAttribute('aria-valuemin','0');progress.setAttribute('aria-valuemax',String(total||1));progress.setAttribute('aria-valuenow',String(done));progress.setAttribute('aria-valuetext',done+' / '+total+uiT(' 份已批改'));
    const fill=node('span');fill.style.width=(total?done/total*100:0)+'%';progress.append(fill);heading.append(progress);
    summary.append(node('span','assignment-review-chevron','›'),heading,node('span','assignment-review-toggle',branch.open?uiT('收起作业'):uiT('查看作业')));branch.append(summary);
    const children=node('div','assignment-review-files');
    if(!matches.length)children.append(node('p','muted',uiT('此作业题尚未导入学生作业，可在“快速导入一份”中选择该作业题，或使用“批量导入”。')));
    else if(matches.length!==total)children.append(node('p','assignment-review-filter-note',uiT('当前筛选显示 ')+matches.length+' / '+total+uiT(' 份作业')));
    matches.sort((a,b)=>(a.import_order||0)-(b.import_order||0)||a.id.localeCompare(b.id)).forEach(r=>{
      const row=node('div','report-record'),button=node('button','report-open',r.filename);
      button.append(node('small',null,(r.student_alias?r.student_alias+' · ':'')+(gradingNames[r.grading_state]||(r.confirmed?uiT('已完成'):uiT('未开始')))));
      button.onclick=safeAction(async()=>{if(!state.busy&&protectChange())await openReport(r.id);});
      const phase=node('span','ai-state state-'+r.status,r.has_ai_result?uiT('分析完成'):r.confirmed?uiT('手动评阅已确认'):statusNames[r.status]||uiT('待处理'));row.append(button,phase);
      if(r.status==='failed'&&!r.has_ai_result){
        const retry=node('button','archive-action',uiT('重试分析'));retry.onclick=safeAction(async()=>{retry.disabled=true;try{const current=await api('reports/'+r.id);await api('reports/'+r.id+'/auto-analysis',{revision:current.revision,retry:true});await refresh();message(uiT('已重新排队分析。'));}finally{retry.disabled=false;}});row.append(retry);
      }
      if(r.status==='waiting_key'){const connect=node('button','archive-action',uiT('配置连接'));connect.onclick=()=>openTeacherSection('settings');row.append(connect);}
      const archive=node('button','archive-action',uiT('归档'));archive.onclick=safeAction(async()=>{if(!window.confirm(uiT('将此报告移出任务列表？已保存的内容仍会保留。')))return;const current=await api('reports/'+r.id);await api('reports/'+r.id+'/archive',{revision:current.revision});await refresh();});row.append(archive);children.append(row);
    });
    branch.append(children);task.append(branch);
    const action=total===0?uiT('等待导入'):done===total?uiT('全部已完成'):drafts.length||done?uiT('继续批改'):uiT('开始批改');
    const resume=node('button','assignment-resume-button',action);
    resume.disabled=total===0||done===total;resume.setAttribute('aria-label',action+'：'+group.title);
    resume.onclick=safeAction(()=>continueAssignment(group.id));task.append(resume);
    if(total&&done===total){const pdfAll=node('button','assignment-export-button assignment-pdf-export',uiT('合并导出 PDF'));pdfAll.onclick=()=>window.LabwisePdfExport.open({path:'assignments/'+encodeURIComponent(group.id)+'/export-pdf',label:group.title+' · '+total+uiT(' 份已确认作业')});task.append(pdfAll);const exportAll=node('button','assignment-export-button',uiT('导出批改包'));exportAll.onclick=safeAction(async()=>{exportAll.disabled=true;try{const pack=await api('assignments/'+encodeURIComponent(group.id)+'/export-review');downloadBase64Package(pack);message(uiT('已开始下载 Word 批改包，请查看浏览器下载记录。'));}finally{exportAll.disabled=false;}});task.append(exportAll);}
    list.append(task);
  }
  if(!visible)list.append(node('p','muted',groups.size?uiT('暂无匹配作业，请调整搜索或批改状态。'):uiT('尚无作业题。先创建作业题，再导入学生作业。')));
}

function renderMetrics(){const reports=state.bootstrap.reports.filter(r=>!r.sample);$('pendingCount').textContent=reports.filter(r=>!r.confirmed).length;$('failedCount').textContent=reports.filter(r=>!r.confirmed&&['failed','waiting_key'].includes(r.status)).length;$('completionRate').textContent=(reports.length?Math.round(reports.filter(r=>r.confirmed).length/reports.length*100):0)+'%';}
function assignmentInfo(){const a=state.bootstrap?.assignments.find(a=>a.id===$('assignmentSelect').value);$('rubricInfo').textContent=a?a.rubric.name+' · '+a.rubric.criteria.length+uiT(' 个评分项'):'';}
async function createReport(){
  if(state.uploading||!protectChange())return;
  const assignment=state.bootstrap.assignments.find(a=>a.id===$('assignmentSelect').value);
  if(!assignment)throw Error(uiT('请先创建并保存作业题和评分标准。'));
  const file=$('reportFile').files[0];
  if(!file||!(/\.docx$/i.test(file.name)))throw Error(uiT('请选择 Word（.docx）文件。'));
  if(file.size>10*1024*1024)throw Error(uiT('文件不能超过 10 MB。'));
  state.uploading=true;$('upload').disabled=true;$('reportFile').disabled=true;$('assignmentSelect').disabled=true;
  try{
    const bytes=new Uint8Array(await file.arrayBuffer());let binary='';
    for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
    const report=await api('reports',{sample:false,assignment_id:assignment.id,assignment_revision:assignment.revision,filename:file.name,file:btoa(binary)});
    state.dirty=false;await openReport(report.id);$('reportFile').value='';
    try{await refresh();}catch{message(uiT('报告已保存，但任务列表刷新失败。'),true);}
    if(report.import_reused)message(uiT('此文件已导入，已打开已有报告，原评分与批改记录已保留。'));
  }finally{state.uploading=false;$('upload').disabled=false;$('reportFile').disabled=false;$('assignmentSelect').disabled=false;}
}
function rememberReview(r){
  const item=state.bootstrap?.reports.find(item=>item.id===r.id);
  if(item)Object.assign(item,{grading_state:r.confirmed?'completed':'in_progress',review_progress:r.review_progress||item.review_progress});
}
async function openReport(id){
  if(state.navigating)return;
  state.navigating=true;
  try{
    let r=await api('reports/'+id+'/start-review',{});rememberReview(r);
    if(!r.confirmed&&(r.analysis||{}).mode!=='deepseek'&&['parsed','ready'].includes(r.status))r=await api('reports/'+id+'/auto-analysis',{revision:r.revision});
    renderReport(r);page('workspace');drawReportList();
  }finally{state.navigating=false;}
}
async function continueAssignment(id,afterConfirm=false){
  if(state.navigating)return;
  if(!afterConfirm&&(state.busy||state.saving||!protectChange()))return;
  state.navigating=true;
  try{
    const result=await api('assignments/'+encodeURIComponent(id)+'/continue-review',{});
    if(!result.report){renderReviewSequence();message(uiT('本作业题的全部作业均已批改完成。'));return;}
    rememberReview(result.report);renderReport(result.report);page('workspace');drawReportList();
    message(afterConfirm?uiT('上一份已确认，已打开下一份未完成作业。'):result.resumed?uiT('已打开本题上次未完成的作业。'):uiT('已开始批改本题的第一份未完成作业。'));
  }finally{state.navigating=false;}
}
function renderReviewSequence(){
  const r=state.report;if(!r)return;
  const reports=(state.bootstrap?.reports||[]).filter(item=>item.assignment_id===r.assignment.id&&!item.sample);
  const done=reports.filter(item=>item.id===r.id?r.confirmed:item.confirmed).length;
  const next=reports.some(item=>item.id!==r.id&&!item.confirmed);
  $('reviewQueueState').textContent=r.assignment.title+uiT(' · 已完成 ')+done+' / '+reports.length+uiT(' 份 · 当前')+(r.confirmed?uiT('已完成'):uiT('批改中'));
  $('confirm').textContent=next?uiT('确认并批改下一份'):uiT('确认评分与反馈');
  $('save').title=uiT('保存草稿，下次从本题继续批改');
}

function reviewPayload(){const scores={};for(const input of $('scores').querySelectorAll('input'))if(input.value!=='')scores[input.dataset.id]=Number(input.value);return {revision:state.report.revision,notes:$('notes').value,feedback:$('feedback').value,scores,suggestion_edits:state.report.suggestion_edits||{},reviews:state.report.reviews,teacher_summary:$('summary').value,map_edits:state.report.map_edits||{},teacher_maps:state.report.teacher_maps||{},annotations:state.report.annotations||[],visual_decisions:Object.fromEntries((state.report.visual_reviews||[]).map(v=>[v.id,v.decision||'pending']))};}
function total(){let score=0,maximum=0,complete=0;for(const input of $('scores').querySelectorAll('input')){maximum+=Number(input.max);if(input.value!==''){score+=Number(input.value);complete++;}}$('total').textContent=uiT`教师评分：${Number(score.toFixed(8))} / ${maximum} · 已填写 ${complete} 项`;}
function applyAIScore(cid){const suggestion=state.report.analysis?.score_suggestions?.find(s=>s.criterion_id===cid);const input=Array.from($('scores').querySelectorAll('input')).find(i=>i.dataset.id===cid);if(!suggestion||suggestion.score==null||!input||state.busy||state.saving)return;input.value=suggestion.score;dirty();total();}
async function generateAIScores(){if(state.busy||state.saving)return;if(state.dirty)await save('save');state.busy=true;$('generateAIScores').disabled=true;try{const report=await api('reports/'+state.report.id+'/score',{revision:state.report.revision});renderReport(report);message(uiT('AI 评分已生成，可核对依据后采纳或修改。'));}finally{state.busy=false;if($('generateAIScores'))$('generateAIScores').disabled=false;}}
function renderAIScores(){
 const r=state.report,host=$('aiScoreSuggestions');if(!host)return;host.replaceChildren();host.append(node('h3',null,uiT('AI 评分建议')));
 const rubric=r.assignment.rubric;if((rubric.processing_mode||(rubric.schema_version==='rubric-understanding.v1'?'ai':'code'))==='code'){host.append(node('p','muted',uiT('本报告使用代码版本：细则由固定规则解析，沿用教师评分流程。')));return;}const basis=node('details','ai-score-basis');basis.append(node('summary',null,uiT('查看本份报告使用的评分依据')));
 if(rubric.summary)basis.append(node('p',null,rubric.summary));
 for(const criterion of rubric.criteria){basis.append(node('b',null,criterion.name+' / '+criterion.maximum_points),node('p',null,criterion.descriptor||uiT('原细则未提供详细等级描述。')));if(criterion.evaluation_maximum!=null)basis.append(node('p','muted',uiT('原始评价量表：')+'0–'+criterion.evaluation_maximum+uiT('；按权重换算后计入总分。')));for(const level of criterion.levels||[])basis.append(node('p',null,level.label+(level.minimum!=null||level.maximum!=null?`（${level.minimum??'…'}–${level.maximum??'…'}）`:'')+'：'+level.descriptor));}
 for(const rule of rubric.special_rules||[])basis.append(node('p',null,uiT('附加规则：')+rule.description));
 if(rubric.source_text)basis.append(node('pre',null,rubric.source_text));host.append(basis);
 const suggestions=r.analysis?.score_suggestions||[];
 if(!suggestions.length){host.append(node('p','muted',uiT('尚无 AI 评分建议。自动分析完成后将显示逐项分数、理由和原文依据。')));if(!['queued','analyzing','waiting_key'].includes(r.status)){const generate=node('button',null,uiT('生成 AI 评分'));generate.id='generateAIScores';generate.type='button';generate.onclick=safeAction(generateAIScores);host.append(generate);}return;}
 const complete=suggestions.every(s=>s.score!=null),sum=suggestions.reduce((n,s)=>n+(s.score??0),0),maximum=rubric.criteria.reduce((n,c)=>n+c.maximum_points,0);
 host.append(node('p','ai-score-total',complete?uiT`建议总分：${Number(sum.toFixed(8))} / ${maximum}${rubric.percentage?uiT('（百分制）'):''}`:uiT('部分项目尚不能评分，暂不显示完整总分。')),node('p','muted',uiT('以下为 AI 建议，可查看依据、采纳或自行修改。采纳后需保存并确认。')));
 const apply=node('button',null,uiT('将建议填入空白评分'));apply.type='button';apply.onclick=()=>{for(const input of $('scores').querySelectorAll('input'))if(input.value==='')applyAIScore(input.dataset.id);};host.append(apply);
 for(const suggestion of suggestions){const criterion=rubric.criteria.find(c=>c.id===suggestion.criterion_id);if(!criterion)continue;const card=node('article','ai-score-card');card.append(node('b',null,criterion.name+'：'+(suggestion.score==null?uiT('暂不能评分'):suggestion.score+' / '+criterion.maximum_points)),node('p',null,suggestion.rationale));
 if(suggestion.raw_base_score!=null&&criterion.evaluation_maximum!=null)card.append(node('p','ai-score-conversion',uiT('原始评价：')+suggestion.raw_base_score+' / '+criterion.evaluation_maximum+uiT('；折算基础分：')+suggestion.base_score+' / '+criterion.maximum_points));
 for(const adjustment of suggestion.adjustments||[])card.append(node('p','ai-score-adjustment',uiT`规则调整 ${adjustment.points>0?'+':''}${adjustment.points}：${adjustment.reason}`));
 if(suggestion.uncertainty)card.append(node('p','ai-score-uncertainty',uiT('待核对：')+suggestion.uncertainty));
 for(const evidence of suggestion.evidence||[]){const link=node('button','ai-score-evidence',evidence.quote);link.type='button';link.title=uiT('定位评分依据原文');link.onclick=()=>void reveal(evidence.paragraph_id,evidence.quote);card.append(link);}
 if(suggestion.score!=null){const adopt=node('button',null,uiT('采纳此项分数'));adopt.type='button';adopt.onclick=()=>applyAIScore(suggestion.criterion_id);card.append(adopt);}host.append(card);}
}
function renderReport(r){const changedReport=state.report?.id!==r.id;state.report=r;state.baseReport=structuredClone(r);state.dirty=false;if(changedReport)clearOriginalPreview();$('headerReportState').textContent=r.student_alias||r.filename;$('filename').textContent=r.filename;$('status').textContent=(r.confirmed?uiT('教师已确认'):uiT('批改中'))+' · '+(r.confirmed&&!r.analysis?uiT('未使用 AI 分析'):statusNames[r.status]||r.status);$('snapshot').textContent=r.assignment.rubric.name+' · v'+r.assignment.rubric.version+' · '+rubricMethodLabel(r.assignment.rubric);renderProcessingNotice(r);$('notes').value=r.notes;$('feedback').value=r.feedback;$('summary').value=r.teacher_summary??'';$('aiSummary').textContent=r.analysis?.mode==='deepseek'?r.analysis.summary:uiT('暂无报告概览。');$('aiAnalysisInfo').textContent=r.analysis?(r.analysis.findings?.length||0)+uiT(' 条建议 · ')+new Date(r.analysis.generated).toLocaleString(globalThis.LabwiseI18n?.locale==='en'?'en-GB':'zh-CN')+(r.error?uiT(' · 显示上次成功结果，本次分析失败'):''):'';$('scores').replaceChildren();r.assignment.rubric.criteria.forEach(c=>{const label=node('label','score-row',c.name+' / '+c.maximum_points);const input=node('input');input.setAttribute('aria-label',c.name+uiT('评分'));input.type='number';input.min=0;input.max=c.maximum_points;input.step='any';input.dataset.id=c.id;input.value=r.scores[c.id]??'';input.oninput=()=>{dirty();total();};label.append(input);$('scores').append(label);});total();renderAIScores();renderMap();renderFindings();applyPreferences();renderReviewSequence();$('export').disabled=!r.confirmed;$('draftState').textContent=r.confirmed?uiT('教师已确认，可导出反馈'):uiT('草稿 · 最近保存 ')+new Date(r.updated).toLocaleString(globalThis.LabwiseI18n?.locale==='en'?'en-GB':'zh-CN');renderAnnotations();renderWordCoverage();window.LabwiseSupport?.renderVisualChecks();if(changedReport)void showOriginal();}
/* BEGIN SOURCE OUTLINE VIEW */
const outlineUI={collapsed:new Set(),seenTables:new Set(),metadata:{},query:'',active:null,editing:false,reportID:null,allExpanded:false};
async function regenerateOutline(){
 if(state.busy||state.saving||state.navigating)return;
 const reportID=state.report?.id;if(!reportID)return;
 if(['queued','running','blocked'].includes(state.report.navigation_job?.state))return;
 if(state.dirty)await save('save');
 state.busy=true;
 try{
  const latest=await api('reports/'+reportID);
  if(state.report?.id!==reportID)return;
  const result=await api('reports/'+reportID+'/regenerate-outline',{revision:latest.revision});
  renderReport(result);message(uiT('中文大纲已排队生成，评分、批注和已确认反馈会保留。'));
 }finally{state.busy=false;}
}
function refreshOutlineSourceMetadata(){
 const doc=$('originalFrame')?.contentDocument;
 if(!doc||!state.report)return;
 outlineUI.metadata=LabwiseOutline.tableMetadata(doc);renderMap();
}
function renderMap(){
 const r=state.report;if(!r)return;
 if(outlineUI.reportID!==r.id){outlineUI.collapsed.clear();outlineUI.seenTables.clear();outlineUI.metadata={};outlineUI.allExpanded=false;outlineUI.active=null;outlineUI.reportID=r.id;outlineUI.query='';$('outlineSearch').value='';}
 const tree=LabwiseOutline.build(r,outlineUI.metadata),host=$('map');host.replaceChildren();
 const title=node('button','outline-document-title',tree.title);title.onclick=()=>{if(tree.paragraph_ids.length)void reveal(tree.paragraph_ids[0]);};host.append(title);
 host.append(node('p','outline-meta',tree.sections+uiT(' 个原文章节 · ')+tree.paragraphs+uiT(' 个段落与对象 · ')+tree.claims+uiT(' 个分论点')));
 const job=r.navigation_job,phase=job?.state;
 const phaseLabels={queued:uiT('中文大纲排队中…'),running:uiT('正在生成中文大纲…'),blocked:uiT('中文大纲等待分析服务连接'),partial:uiT('中文大纲有缺项，可重新生成'),failed:uiT('中文大纲生成失败，可重试'),cancelled:uiT('中文大纲任务已取消')};
 const regenerate=node('button','outline-regenerate',['queued','running','blocked'].includes(phase)?phaseLabels[phase]:uiT('重新生成中文大纲'));
 regenerate.type='button';regenerate.disabled=state.busy||state.saving||['queued','running','blocked'].includes(phase);regenerate.onclick=safeAction(regenerateOutline);host.append(regenerate);
 if(phaseLabels[phase]){const progress=node('p','outline-generation-status',job.error||phaseLabels[phase]);progress.setAttribute('role','status');host.append(progress);}
 const coverage=tree.coverage,check=node('details','outline-coverage '+coverage.state);
 const summary=node('summary',null,(coverage.state==='complete'?uiT('原文定位完整：'):uiT('导航待核对：'))+coverage.covered+' / '+coverage.total);check.append(summary);
 const count=(label,value)=>node('p',null,label+value.covered+' / '+value.total);
 check.append(count(uiT('章节标题：'),coverage.headings),count(uiT('正文段落：'),coverage.categories.paragraph),count(uiT('参考文献条目：'),coverage.categories.reference),count(uiT('表格内段落：'),coverage.categories.table_cell),count(uiT('图注与表注：'),coverage.categories.caption),count(uiT('图形对象：'),coverage.objects));
 for(const [label,ids] of [[uiT('遗漏段落：'),coverage.missing],[uiT('遗漏标题：'),coverage.headings.missing],[uiT('遗漏对象：'),coverage.objects.missing],[uiT('重复定位：'),coverage.duplicates],[uiT('失效定位：'),coverage.invalid],[uiT('失效模型引用：'),coverage.invalid_model_refs],[uiT('需 OCR 核对：'),coverage.unreadable]])if(ids.length)check.append(node('p','outline-check-warning',label+ids.join(', ')));
 if(tree.groups)check.append(node('p',null,tree.groups+uiT(' 个模型结构分组；保留原文章节名称。')));
 check.append(count(uiT('正文中文概括：'),coverage.summaries.body));
 check.append(node('p',coverage.summaries.state==='complete'?'':'outline-check-warning',(coverage.summaries.state==='complete'?uiT('中文概括覆盖完整：'):uiT('中文概括待补全：'))+coverage.summaries.covered+' / '+coverage.summaries.total));
 if(coverage.summaries.missing.length)check.append(node('p','outline-check-warning',uiT('待概括段落：')+coverage.summaries.missing.join(', ')));
 for(const issue of coverage.summaries.invalid)check.append(node('p','outline-check-warning',uiT('失效中文概括：')+issue.paragraph_id+' · '+issue.reason));
 check.append(node('p','muted',uiT('中文概括与段落作用是阅读辅助草稿，可点击核对原文；不改变原文主张或教师评分。')));host.append(check);
 const query=outlineUI.query.trim().toLowerCase(),claimsOnly=state.map==='claims';
 const hasPoint=n=>n.kind==='claim'||n.children?.some(hasPoint);
 const matches=n=>n.title.toLowerCase().includes(query)||n.section_role?.toLowerCase().includes(query)||n.quote?.toLowerCase().includes(query)||n.children?.some(matches);
 const list=node('ul','outline-tree');list.setAttribute('aria-label',uiT('文章章节、段落与分论点'));
 const labels={paragraph:uiT('段落 '),reference:uiT('文献 '),table_cell:uiT('表格段落 '),caption:uiT('图表注 '),object:uiT('图形 ')};
 function draw(nodes,parent,depth){for(const n of LabwiseOutline.ordered(nodes)){
  if(query&&!matches(n))continue;if(claimsOnly&&!hasPoint(n))continue;
  if(n.kind==='table'&&!outlineUI.seenTables.has(n.key)){outlineUI.seenTables.add(n.key);if(!outlineUI.allExpanded)outlineUI.collapsed.add(n.key);}
  const item=node('li','outline-item '+n.kind),row=node('div','outline-row');row.style.setProperty('--outline-depth',depth);
  const children=n.children||[],expandable=children.length>0,collapsed=outlineUI.collapsed.has(n.key)&&!query;
  const display=n.kind==='paragraph'?labels[n.category]+n.ordinal+' · '+(n.summary?n.title:uiT('待补充中文概括')):n.kind==='table'?uiT('表格 ')+n.title.replace(/^t/,'')+' · '+children.length+uiT(' 个段落'):n.title;
  const toggle=node('button','outline-toggle',expandable?(collapsed?'▸':'▾'):'');toggle.disabled=!expandable;toggle.setAttribute('aria-label',(collapsed?uiT('展开'):uiT('收起'))+display);if(expandable){toggle.setAttribute('aria-expanded',String(!collapsed));toggle.onclick=()=>{if(collapsed)outlineUI.collapsed.delete(n.key);else outlineUI.collapsed.add(n.key);renderMap();};}
  const label=node('button','outline-link',display);label.dataset.outlineKey=n.key;label.title=n.quote||display;label.setAttribute('aria-label',(n.kind==='claim'?uiT('分论点：'):n.kind==='paragraph'?uiT('原文段落：'):uiT('章节：'))+display);if(outlineUI.active===n.key)label.setAttribute('aria-current','location');
  label.onclick=()=>{outlineUI.active=n.key;host.querySelectorAll('[aria-current]').forEach(el=>el.removeAttribute('aria-current'));label.setAttribute('aria-current','location');void reveal(n.paragraph_ids[0],n.quote,n.page);};
  if(n.section_role)label.append(node('small','outline-paragraph-role',uiT('作用：')+n.section_role));
  else if(n.kind==='paragraph')label.append(node('small','outline-paragraph-role pending',uiT('中文概括尚未生成，可点击阅读原文。')));
  row.append(toggle,node('span','outline-symbol',n.kind==='claim'?'•':n.kind==='paragraph'?'¶':'≡'),label);
  if(n.model_group)row.append(node('span','outline-group-tag',uiT('结构分组')));
  if(outlineUI.editing&&n.kind!=='table'){const edit=node('button','outline-edit','✎');edit.setAttribute('aria-label',uiT('重命名')+display);edit.onclick=()=>{const value=window.prompt(uiT('编辑导航标题'),n.title);if(!value?.trim())return;r.map_edits??={};r.map_edits[n.key]=value.trim().slice(0,500);dirty();renderMap();};row.append(edit);}
  item.append(row);if(expandable&&!collapsed){const nested=node('ul','outline-children');draw(children,nested,depth+1);item.append(nested);}parent.append(item);
 }}
 draw(tree.children,list,0);host.append(list);
 if(!list.children.length)host.append(node('p','outline-empty',query?uiT('没有匹配的章节、段落或分论点。'):claimsOnly?uiT('暂无分论点。'):uiT('尚未识别出文章结构。')));
 $('editOutline').setAttribute('aria-pressed',String(outlineUI.editing));
}
/* END SOURCE OUTLINE VIEW */
$('outlineSearch').oninput=()=>{outlineUI.query=$('outlineSearch').value;renderMap();};
$('editOutline').onclick=()=>{outlineUI.editing=!outlineUI.editing;renderMap();};
$('collapseOutline').onclick=()=>{outlineUI.allExpanded=false;outlineUI.collapsed.clear();const tree=LabwiseOutline.build(state.report,outlineUI.metadata);function collapse(nodes){nodes.forEach(n=>{if(n.children?.length){outlineUI.collapsed.add(n.key);collapse(n.children);}});}collapse(tree.children);renderMap();};
$('expandOutline').onclick=()=>{outlineUI.allExpanded=true;outlineUI.collapsed.clear();renderMap();};
$('copyOutline').onclick=()=>{if(!state.report)return;$('outlineMarkdown').value=LabwiseOutline.markdown(LabwiseOutline.build(state.report,outlineUI.metadata));$('outlineExportDialog').showModal();};
$('closeOutlineExport').onclick=()=>$('outlineExportDialog').close();
$('downloadOutline').onclick=()=>{download($('outlineMarkdown').value,state.report.filename.replace(/\.[^.]+$/,'')+'-outline.md','text/markdown;charset=utf-8');message(uiT('Markdown 文件已生成，可导入 Notion。'));};
$('copyOutlineText').onclick=safeAction(async()=>{try{if(!navigator.clipboard?.writeText)throw Error('Clipboard unavailable');await navigator.clipboard.writeText($('outlineMarkdown').value);message(uiT('Markdown 已复制，可粘贴到 Notion。'));}catch{$('outlineMarkdown').focus();$('outlineMarkdown').select();message(uiT('请复制已选中的 Markdown，或下载文件。'));}});
async function decideFinding(fid,action,decision,feedback){
 if(state.busy||state.saving)throw Error(uiT('请等待当前保存完成。'));
 if(state.dirty)await save('save');
 state.saving=true;
 try{
  const r=await api('reports/'+state.report.id+'/'+action,{revision:state.report.revision,finding_id:fid,decision,feedback});
  renderReport(r);await refresh();message(action==='reopen-finding'?uiT('已进入修改模式，修改后请重新确认。'):uiT('建议已确认并保存。'));
 }finally{state.saving=false;}
}
function renderFindings(){
 const r=state.report;const host=$('findings');host.replaceChildren();
 if(!r.analysis?.findings.length)host.append(node('p','muted',uiT('暂无评阅建议。')));
 if(r.analysis?.review_verification?.held){const pending=node('details','review-held');pending.append(node('summary',null,uiT('待核对建议')+' · '+r.analysis.review_verification.held));pending.append(node('p','muted',uiT('以下候选未通过全文证据核验，未加入学生反馈。')));for(const f of r.analysis.held_findings||[]){pending.append(node('b',null,f.title),node('p',null,f.rationale),node('p','muted',(f.evidence_verification?.reasons||[]).map(code=>uiT(({verification_unavailable:'全文核验暂不可用',fulltext_not_verified:'全文依据尚未确认',missing_locatable_support:'缺少可定位依据',visual_evidence_requires_teacher_check:'图像依据需教师核对',not_reported_is_not_not_performed:'未报告不能推定为未做到',unsupported_feedback_numbers:'建议含未获原文支持的数值',absence_scope_not_verified:'缺失判断尚未核实',missing_fulltext_search:'缺少全文检索依据',possible_contrary_evidence:'其他段落可能已有说明',absence_visual_scope_unverified:'图形范围尚未核验',invalid_claim_type:'判断类型待核对'})[code]||'全文依据尚未确认')).join(' · ')));}host.append(pending);}
 r.analysis?.findings.forEach(f=>{
  const decision=r.reviews[f.id]||'pending',locked=['accepted','rejected'].includes(decision);
  const card=node('article','finding '+f.kind+(locked?' finding-confirmed':''));card.id='finding-'+f.id;card.tabIndex=0;
  const heading=node('div','row');heading.append(node('span','num',f.id),node('b',null,f.title));
  if(locked)heading.append(node('span','finding-confirmed-badge',decision==='rejected'?uiT('✓ 已确认 · 不采纳'):uiT('✓ 已确认')));
  card.append(heading,node('small','muted',uiT('评分项目：')+(r.assignment.rubric.criteria.find(c=>c.id===f.criterion_id)?.name||f.criterion_id)),node('p',null,f.rationale));
  if(f.evidence_verification?.state==='supported'){const checked=node('details','review-source-check');checked.append(node('summary',null,uiT('全文证据核验依据')));for(const ref of f.evidence_verification.evidence||[]){const link=node('button','evidence-link',ref.quote);link.type='button';link.onclick=()=>void reveal(ref.paragraph_id,ref.quote);checked.append(link);}card.append(checked);}
  const evidence=node('button','evidence-link',f.quote?'↗ '+f.quote:uiT('↗ 定位 Word 图表 ')+(f.object_id||'').replace(/^v/,''));evidence.onclick=()=>void reveal(f.paragraph_ids.find(pid=>!f.quote||r.paragraphs.find(p=>p.id===pid)?.text.includes(f.quote))||f.paragraph_ids[0],f.quote);card.append(evidence);
  const value=r.suggestion_edits?.[f.id]??f.feedback;
  if(locked){
   card.append(node('p','confirmed-feedback',value));const edit=node('button','finding-edit',uiT('修改'));edit.onclick=safeAction(()=>decideFinding(f.id,'reopen-finding',null,value));card.append(edit);
  }else{
   const draft=node('textarea');draft.rows=3;draft.setAttribute('aria-label',f.title+uiT('反馈草稿'));draft.value=value;
   draft.oninput=()=>{r.suggestion_edits??={};r.suggestion_edits[f.id]=draft.value;r.reviews[f.id]='pending';dirty();};card.append(draft);
   const actions=node('div','row');for(const [key,label] of [['accepted',uiT('确认建议')],['rejected',uiT('不采纳')]]){const button=node('button',key==='accepted'?'primary':'',label);button.onclick=safeAction(()=>decideFinding(f.id,'decide-finding',key,draft.value));actions.append(button);}card.append(actions);
  }
  card.onmouseenter=()=>link(f,'card');card.onmouseleave=clearLinks;card.onfocusin=()=>link(f,'card');card.onfocusout=clearLinks;host.append(card);
 });
 $('originalFrame')?.contentWindow?.postMessage({type:'labwise:review-marks',findings:r.analysis?.findings||[],reviews:r.reviews},location.origin);
}

async function reveal(id,quote,page){const paragraph=state.report?.paragraphs.find(p=>p.id===id);const query=quote||paragraph?.text;if(!query)return;pendingAnchor={type:'labwise:locate',quote:quote||(!paragraph?.object_only?query:''),paragraph_id:id,word_index:paragraph?.anchor?.paragraph_index,object_only:paragraph?.object_only,page:page||paragraph?.page||null};await showOriginal();sendAnchor();}
function clearLinks(){document.querySelectorAll('.linked').forEach(n=>n.classList.remove('linked'));document.querySelectorAll('.source-p.strength,.source-p.issue').forEach(n=>n.classList.remove('strength','issue'));}
function link(f,origin){clearLinks();$('finding-'+f.id)?.classList.add('linked');document.querySelectorAll('#map [data-finding]').forEach(n=>{if(n.dataset.finding===f.id)n.classList.add('linked');});void reveal(f.paragraph_ids.find(id=>!f.quote||state.report.paragraphs.find(p=>p.id===id)?.text.includes(f.quote))||f.paragraph_ids[0],f.quote);const target=origin==='map'?$('finding-'+f.id):document.querySelector('#map .linked');const container=origin==='map'?$('findings').closest('.scroll'):$('map');if(target&&container){const c=container.getBoundingClientRect(),t=target.getBoundingClientRect();if(t.top<c.top||t.bottom>c.bottom)container.scrollTo({top:container.scrollTop+t.top-c.top-25,behavior:'smooth'});}}
async function save(action){
 if(state.busy||state.saving||state.navigating)throw Error(uiT('请等待当前操作完成。'));
 for(const input of $('scores').querySelectorAll('input'))if(!input.checkValidity())throw Error(uiT('请检查各项评分是否在允许范围内。'));
 state.saving=true;document.querySelectorAll('.workspace .column').forEach(n=>n.inert=true);$('save').disabled=true;$('confirm').disabled=true;
 try{
  const payload=reviewPayload(),latest=await api('reports/'+state.report.id);
  if(action==='confirm'&&latest.status==='analyzing')throw Error(uiT('报告正在分析，请先保存草稿，待分析完成并核对建议后再确认。'));
  if(latest.revision!==payload.revision){if(!sameTeacherFields(state.baseReport,latest))throw Error(uiT('报告已有其他评阅修改，当前输入已保留。请先导出当前输入，再重新打开报告核对，避免覆盖。'));payload.revision=latest.revision;}
  const r=await api('reports/'+state.report.id+'/'+action,payload);renderReport(r);
  try{await refresh();renderReviewSequence();}catch{message(uiT('评阅已保存，但任务列表刷新失败。可返回工作台后继续。'),true);return;}
  if(action==='confirm'){
   try{await continueAssignment(r.assignment.id,true);}catch{message(uiT('本份评分已确认，但下一份打开失败。请返回工作台点击“继续批改”。'),true);}
  }else message(uiT('草稿已保存，下次点击本作业题的“继续批改”即可接着处理。'));
 }finally{state.saving=false;document.querySelectorAll('.workspace .column').forEach(n=>n.inert=false);$('save').disabled=false;$('confirm').disabled=false;}
}

function analysisNotice(r){
 if(r.confirmed)return '';
 if(r.status==='queued')return uiT('排队中');
 if(r.status==='analyzing')return uiT('正在处理报告…');
 if(r.status==='waiting_key')return uiT('等待服务连接，请在设置中配置访问密钥。');
 if(r.status==='failed')return uiT('处理失败，请在工作台重试。');
 return '';
}
function renderProcessingNotice(r,update=''){
 const notice=$('workNotice');notice.textContent=update||analysisNotice(r);notice.hidden=!notice.textContent;
 window.LabwiseSupport?.renderNotice(r);
}
const teacherFields=['filename','student_alias','notes','feedback','scores','reviews','suggestion_edits','teacher_summary','map_edits','teacher_maps','annotations','visual_reviews','assignment','confirmed'];
function sameTeacherFields(a,b){return teacherFields.every(key=>JSON.stringify(a?.[key]??null)===JSON.stringify(b?.[key]??null));}
let polling=false;
async function pollAutomaticResults(){
 if(polling||document.hidden||state.navigating||state.saving||state.uploading||submissionImport.running||!state.bootstrap)return;
 polling=true;try{
  const data=await api('bootstrap');state.bootstrap=data;drawReportList();renderMetrics();renderReviewSequence();
  if(assignmentEditor.id)drawSavedSubmissions(assignmentEditor.id);
  if(state.section==='workspace'&&state.report&&!state.busy){
   const id=state.report.id,latest=await api('reports/'+id);
   if(state.section!=='workspace'||state.report?.id!==id)return;
   if(latest.revision!==state.report.revision||latest.status!==state.report.status){
    if(!state.dirty)renderReport(latest);
    else{$('status').textContent=(latest.confirmed?uiT('已完成'):uiT('批改中'))+' · '+(statusNames[latest.status]||latest.status);renderProcessingNotice(latest,latest.analysis?.mode==='deepseek'?uiT('先保存当前修改以查看更新。'):'');}
   }
  }
 }catch{}finally{polling=false;}
}
setInterval(pollAutomaticResults,2500);

function openTeacherSection(name){if(state.busy||state.saving||submissionImport.running){message(uiT('当前处理尚未完成，请稍候。'));return false;}if(!protectChange())return false;state.dirty=false;page(name);if(name==='settings')loadPreferencesForm();if(name==='standards')renderStandards();if(name==='analytics')renderAnalytics();return true;}
function applyPreferences(){const prefs=state.bootstrap?.settings?.preferences||{};const course=prefs.course_name||uiT('我的课程'),term=prefs.term||uiT('个人教师工作区');$('teacherGreeting').textContent=uiT('你好，')+(prefs.name||uiT('老师'));$('courseName').textContent=course;$('courseTerm').textContent=term;$('dashboardTerm').textContent=term;const avatar=document.querySelector('.avatar');avatar.textContent=(prefs.name||uiT('师')).slice(0,1);avatar.setAttribute('aria-label',uiT('用户：')+(prefs.name||uiT('老师')));}
function loadPreferencesForm(){const p=state.bootstrap?.settings?.preferences||{};$('teacherName').value=p.name||uiT('老师');$('courseLabel').value=p.course_name||uiT('我的课程');$('termLabel').value=p.term||'';$('readingSize').value=p.font_size||'14';$('readingSpace').value=p.line_height||'1.95';loadArchived().catch(e=>message(e.message,true));renderTeacherActivity();}
function renderTeacherActivity(){const list=$('activityList');if(!list)return;list.replaceChildren();const events=readLocal(storageKeys.activity,[]);if(!events.length)list.append(node('p','muted',uiT('暂无操作记录。')));for(const event of events.slice(0,20)){const row=node('div','activity-row');row.append(node('span',null,event.action),node('small',null,new Date(event.time).toLocaleString(globalThis.LabwiseI18n?.locale==='en'?'en-GB':'zh-CN')));list.append(row);}}
async function loadArchived(){
  let box=$('archivedRecords');if(!box){box=node('article','panel settings-note');box.id='archivedRecords';$('settingsSettings').append(box);}box.replaceChildren(node('h2',null,uiT('已归档记录')));
  const records=await api('archived');if(!records.assignments.length&&!records.reports.length)box.append(node('p','muted',uiT('暂无归档记录。')));
  for(const [kind,list] of [['assignments',records.assignments],['reports',records.reports]])for(const item of list){const row=node('div','row');row.append(node('span',null,item.title||item.filename));const restore=node('button',null,uiT('恢复'));restore.onclick=safeAction(async()=>{await api(kind+'/'+item.id+'/unarchive',{revision:item.revision});await refresh();await loadArchived();message(uiT('已恢复。'));});row.append(restore);box.append(row);}
}
document.querySelectorAll('.nav-item').forEach((b,i)=>b.onclick=()=>openTeacherSection(teacherViews[i].name));
$('newAssignmentEntry').onclick=()=>{if(openTeacherSection('assignments')){resetAssignment();$('assignmentTitle').focus();}};
$('assignmentSelect').onchange=assignmentInfo;$('reportSearch').oninput=drawReportList;$('reportFilter').onchange=drawReportList;
$('refresh').onclick=safeAction(async()=>{if(state.busy||submissionImport.running)throw Error(uiT('请等待当前处理完成。'));await refresh();if(state.report&&state.section==='workspace'&&!state.dirty)renderReport(await api('reports/'+state.report.id));message(uiT('记录已刷新。'));});
$('upload').onclick=safeAction(()=>createReport(false),'import');
$('back').onclick=safeAction(async()=>{if(openTeacherSection('home'))await refresh();});
$('outlineTab').onclick=()=>{state.map='outline';$('outlineTab').classList.add('active');$('claimsTab').classList.remove('active');renderMap();};
$('claimsTab').onclick=()=>{state.map='claims';$('claimsTab').classList.add('active');$('outlineTab').classList.remove('active');renderMap();};
for(const id of ['notes','feedback','summary'])$(id).oninput=dirty;
$('save').onclick=safeAction(()=>save('save'));$('confirm').onclick=()=>window.LabwiseSupport.openConfirmation();
$('renameReport').onclick=safeAction(async()=>{if(state.busy)throw Error(uiT('请等待分析完成。'));if(state.dirty)await save('save');const alias=window.prompt(uiT('学生姓名或匿名编号（可留空）'),state.report.student_alias||'');if(alias===null)return;const name=window.prompt(uiT('报告显示名称'),state.report.filename);if(name===null)return;renderReport(await api('reports/'+state.report.id+'/metadata',{revision:state.report.revision,filename:name,student_alias:alias}));await refresh();message(uiT('报告信息已保存。'));});
$('preferencesForm').onsubmit=async e=>{e.preventDefault();try{await api('preferences',{name:$('teacherName').value,course_name:$('courseLabel').value,term:$('termLabel').value,font_size:$('readingSize').value,line_height:$('readingSpace').value});await refresh();recordTeacherAction(uiT('更新课程与阅读设置'));message(uiT('个人偏好已保存。'));}catch(error){message(error.message,true);}};
async function saveEvaluationLanguage(event){
 event.preventDefault();
 const button=$('saveEvaluationLanguage');if(button.disabled)return;
 const language=$('evaluationLanguage').value;button.disabled=true;
 try{
  const result=await api('evaluation-language',{evaluation_language:language});
  state.bootstrap.settings.evaluation_language=result.evaluation_language;
  $('evaluationLanguageStatus').textContent=uiT('评价语言已保存，对后续分析生效。');
 }catch(error){$('evaluationLanguageStatus').textContent=error.message;}
 finally{button.disabled=false;}
}
$('evaluationLanguageForm').onsubmit=saveEvaluationLanguage;
$('evaluationLanguage').onchange=()=>{$('evaluationLanguageStatus').textContent=uiT('评价语言已更改，请保存。');};
$('settingsForm').onsubmit=async e=>{e.preventDefault();try{const editing=!$('apiKeyEditor').hidden,key=$('apiKey').value;if(editing&&!key)throw Error(uiT('请输入访问密钥。'));const result=await api('settings',{model:$('model').value,api_key:editing?key:''});await refresh();message(result.has_key?(editing?uiT('密钥已保存，请测试分析接口。'):uiT('模型设置已保存，请检查当前测试状态。')):uiT('尚未连接，请输入访问密钥。'),!result.has_key);}catch(error){message(error.message,true);}};
$('model').onchange=()=>{if($('model').value!==state.bootstrap.settings.model){$('connectionBadge').textContent=uiT('待保存');$('keyState').textContent=uiT('模型已更改，请先保存再测试');$('testAnalysis').disabled=true;$('testConnection').disabled=true;}else renderConnectionSettings(state.bootstrap.settings);};
$('replaceKey').onclick=()=>{$('apiKeyEditor').hidden=false;$('connectActions').hidden=false;$('connectedActions').hidden=true;$('cancelKeyChange').hidden=false;$('apiKey').required=true;$('apiKey').focus();};
$('cancelKeyChange').onclick=()=>renderConnectionSettings(state.bootstrap.settings);
$('clearKey').onclick=safeAction(async()=>{if(!window.confirm(uiT('确定删除本机保存的访问密钥吗？')))return;await api('settings',{model:$('model').value,clear_key:true});await refresh();$('apiTestResult').textContent=uiT('访问密钥已删除。');message(uiT('访问密钥已删除。'));});
$('testConnection').onclick=safeAction(async()=>{const button=$('testConnection');button.disabled=true;try{await api('connection',{});$('apiTestResult').textContent=uiT('连接成功：模型列表接口返回正常。分析接口尚需单独测试。');message(uiT('连接正常。'));}catch(e){$('apiTestResult').textContent=uiT('连接失败：')+e.message;throw e;}finally{button.disabled=false;}});
$('export').onclick=()=>{if(state.busy||state.saving)return message(uiT('请等待当前操作完成。'));if(state.dirty)return message(uiT('存在未保存修改，请先重新确认。'),true);$('exportDialog').showModal();};
function download(content,filename,type){const url=URL.createObjectURL(new Blob([content],{type}));const a=node('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
$('printExport').onclick=safeAction(async()=>{const popup=window.open('','_blank');if(!popup)throw Error(uiT('浏览器阻止了打印窗口，请允许弹出窗口后重试。'));try{const exported=await api('reports/'+state.report.id+'/export-html');popup.document.open();popup.document.write(exported.content);popup.document.close();setTimeout(()=>popup.print(),400);$('exportDialog').close();}catch(e){popup.close();throw e;}});
$('wordExport').onclick=safeAction(async()=>{const exported=await api('reports/'+state.report.id+'/export-docx');const binary=atob(exported.content);const bytes=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);download(bytes,exported.filename,exported.content_type);message(uiT('已开始下载反馈摘要 Word，请查看浏览器下载记录。'));});
$('turnitinExport').onclick=safeAction(async()=>{const exported=await api('reports/'+state.report.id+'/export-turnitin');if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(exported.content);else{const area=node('textarea');area.value=exported.content;area.style.position='fixed';area.style.opacity='0';document.body.append(area);area.select();document.execCommand('copy');area.remove();}$('exportDialog').close();message(uiT('Turnitin 人工录入摘要已复制。'));});
$('pdfExport').onclick=()=>{if(state.dirty||!state.report?.confirmed)return message(uiT('请先保存并确认当前评分。'),true);$('exportDialog').close();window.LabwisePdfExport.open({path:'reports/'+state.report.id+'/export-pdf',label:state.report.filename,revision:state.report.revision});};
$('closeExport').onclick=()=>$('exportDialog').close();
$('history').onclick=safeAction(async()=>{if(state.busy||state.saving)throw Error(uiT('请等待当前操作完成。'));const data=await api('reports/'+state.report.id+'/revisions');$('versions').replaceChildren();if(!data.revisions.length)$('versions').append(node('p','muted',uiT('尚无历史版本，保存草稿后自动生成。')));data.revisions.forEach(v=>{const b=node('button',null,uiT('恢复 ')+new Date(v.created).toLocaleString(globalThis.LabwiseI18n?.locale==='en'?'en-GB':'zh-CN'));b.onclick=safeAction(async()=>{if(!protectChange())return;const restored=await api('reports/'+state.report.id+'/restore',{revision:state.report.revision,version_id:v.id});renderReport(restored);$('historyDialog').close();message(uiT('已恢复为新的草稿版本。'));});$('versions').append(b);});$('historyDialog').showModal();});$('closeHistory').onclick=()=>$('historyDialog').close();
$('textExport').onclick=safeAction(async()=>{const result=await api('reports/'+state.report.id+'/export');download(result.content,result.filename,'text/plain;charset=utf-8');message(uiT('已开始下载文字版，请查看浏览器下载记录。'));});
window.addEventListener('beforeunload',e=>{if(state.dirty||assignmentEditor.dirty||state.uploading||state.saving||state.busy||submissionImport.running||assignmentEditor.loading){e.preventDefault();e.returnValue='';}});
let navigating=false;
async function route(){
  if(navigating)return;navigating=true;
  try{
    if(state.busy||state.saving||submissionImport.running||!protectChange()){history.replaceState(null,'',state.section==='workspace'&&state.report?'#review='+encodeURIComponent(state.report.id):'#'+state.section);return;}
    const hash=location.hash.slice(1);state.dirty=false;
    if(hash.startsWith('review=')){await openReport(decodeURIComponent(hash.slice(7)));return;}
    const name=teacherViews.some(v=>v.name===hash)?hash:'home';page(name);if(name==='settings')loadPreferencesForm();if(name==='standards')renderStandards();if(name==='analytics')renderAnalytics();
  }catch(e){message(e.message,true);page('reports');}finally{navigating=false;}
}
window.addEventListener('popstate',route);
(async()=>{initTeacherNavigation();initAssignmentEditor();try{await refresh();await route();}catch(e){message(uiT('暂时无法连接应用。请确认服务已启动，再点击刷新记录。')+e.message,true);}})();

$('openStandards').onclick=()=>openTeacherSection('standards');
document.querySelector('.assignment-entry').onclick=()=>openTeacherSection('assignments');$('homeNav').onclick=()=>openTeacherSection('home');
$('usageHelp').onclick=()=>$('helpDialog').showModal();$('closeHelp').onclick=()=>$('helpDialog').close();
$('testAnalysis').onclick=safeAction(async()=>{const button=$('testAnalysis');button.disabled=true;$('apiTestResult').textContent=uiT('正在发送不含学生资料的接口测试请求…');try{const result=await api('test-analysis',{});await refresh();$('apiTestResult').textContent=uiT('测试成功：')+result.model+uiT(' 已返回可解析、证据引用有效的分析结果。');}catch(e){await refresh().catch(()=>{});$('apiTestResult').textContent=uiT('测试失败：')+e.message;throw e;}finally{button.disabled=false;}});
function closeTeacherNavigation(){document.querySelector('.dashboard-nav').classList.remove('mobile-open');document.body.classList.remove('nav-open');$('teacherNavBackdrop').hidden=true;$('teacherNavToggle').setAttribute('aria-expanded','false');}
function initTeacherNavigation(){const nav=document.querySelector('.dashboard-nav');const toggle=node('button','sidebar-toggle',uiT('导航'));toggle.id='teacherNavToggle';toggle.setAttribute('aria-expanded','false');document.querySelector('.top-actions').prepend(toggle);const backdrop=node('button','nav-backdrop');backdrop.id='teacherNavBackdrop';backdrop.hidden=true;backdrop.setAttribute('aria-label',uiT('关闭侧边导航'));document.body.append(backdrop);backdrop.onclick=closeTeacherNavigation;toggle.onclick=()=>{if(toggle.getAttribute('aria-expanded')==='true'){closeTeacherNavigation();return;}nav.classList.add('mobile-open');document.body.classList.add('nav-open');backdrop.hidden=false;toggle.setAttribute('aria-expanded','true');};document.addEventListener('keydown',e=>{if(e.key==='Escape')closeTeacherNavigation();});}
let originalURL=null,originalGeneration=0,readerReady=false,pendingAnchor=null,currentOriginalSelection=null;
function clearOriginalPreview(){originalGeneration++;readerReady=false;pendingAnchor=null;currentOriginalSelection=null;if(originalURL)URL.revokeObjectURL(originalURL);originalURL=null;$('originalFrame')?.remove();$('originalNotice')?.remove();$('sourceScroll').classList.add('showing-original');}
function sendAnchor(){const frame=$('originalFrame');if(readerReady&&frame&&pendingAnchor){frame.contentWindow.postMessage(pendingAnchor,location.origin);pendingAnchor=null;$('sourceScroll').scrollIntoView?.({block:'center',behavior:'smooth'});}}
async function showOriginal(){
 const reportID=state.report?.id;if(!reportID)return;
 $('sourceScroll').classList.add('showing-original');if($('originalFrame'))return;
 const generation=++originalGeneration;
 let notice=$('originalNotice');if(!notice){notice=node('div','original-preview-notice');notice.id='originalNotice';notice.setAttribute('role','status');$('sourceScroll').prepend(notice);}
 notice.hidden=false;notice.replaceChildren(node('span',null,uiT('正在载入原文件，请稍候…')));
 try{
  const data=await api('reports/'+reportID+'/source');if(generation!==originalGeneration)return;
  const encoded=data.file,isWord=data.filename.toLowerCase().endsWith('.docx');
  if(isWord){const frame=node('iframe');frame.id='originalFrame';frame.title=uiT('Word 原文与批注');frame.dataset.readerMode='word';frame.src='/word-reader.html?embed=1&report='+encodeURIComponent(reportID);notice.hidden=true;$('sourceScroll').append(frame);return;}
  const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));originalURL=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
  const frame=node('iframe');frame.id='originalFrame';frame.title=uiT('原文件分页预览');frame.src='/original-reader.html?v=visual-1&file='+encodeURIComponent(originalURL);
  notice.replaceChildren(node('span',null,uiT('正在显示上传的原始 PDF，保留原文件分页和排版。')));
  const open=node('a',null,uiT('独立窗口打开'));open.href=originalURL;open.target='_blank';open.rel='noopener';notice.append(open);
  notice.hidden=true;$('sourceScroll').append(frame);
 }catch(e){if(generation!==originalGeneration)return;showOriginalError(e.message);}
}
function showOriginalError(detail){
 readerReady=false;const notice=$('originalNotice');if(!notice)return;notice.hidden=false;notice.replaceChildren(node('span',null,uiT('原文件预览暂不可用：')+detail+uiT(' 当前评阅输入会保留。')));
 const retry=node('button',null,uiT('重新加载原文件'));retry.type='button';retry.onclick=()=>{clearOriginalPreview();void showOriginal();};notice.append(retry);
 const downloadSource=node('button',null,uiT('下载原稿核对'));downloadSource.type='button';downloadSource.onclick=safeAction(async()=>{const source=await api('reports/'+state.report.id+'/source');const bytes=Uint8Array.from(atob(source.file),c=>c.charCodeAt(0));download(bytes,source.filename,source.filename.toLowerCase().endsWith('.docx')?'application/vnd.openxmlformats-officedocument.wordprocessingml.document':'application/pdf');message(uiT('已开始下载原稿，请查看浏览器下载记录。'));});notice.append(downloadSource);
 const report=node('button',null,uiT('报告预览问题'));report.type='button';report.onclick=()=>window.LabwiseSupport?.openFeedback('preview');notice.append(report);
}

$('showOriginal').onclick=()=>{clearOriginalPreview();void showOriginal();};
window.addEventListener('pagehide',()=>{if(originalURL)URL.revokeObjectURL(originalURL);});

function renderAnnotations(){
 const host=$('originalAnnotations');host.replaceChildren();
 if(!state.report.annotations?.length){host.append(node('p','muted',uiT('在原文件中选中文字，点击“添加批注”开始评阅。')));return;}
 state.report.annotations.forEach((a,index)=>{const card=node('article','original-annotation');card.append(node('b',null,a.paragraph_id?uiT('Word 段落 ')+a.paragraph_id+uiT(' · 原文批注'):uiT('第 ')+a.page+uiT(' 页 · 原文批注')),node('blockquote',null,a.quote));const note=node('textarea');note.rows=3;note.value=a.note;note.setAttribute('aria-label',uiT('第 ')+a.page+uiT(' 页批注'));note.oninput=()=>{a.note=note.value;dirty();};const locate=node('button',null,uiT('定位原页'));locate.onclick=()=>void reveal(a.paragraph_id,a.quote,a.page);const remove=node('button',null,uiT('移除批注'));remove.onclick=()=>{state.report.annotations.splice(index,1);dirty();renderAnnotations();};const accept=node('button',null,uiT('加入学生反馈'));accept.onclick=()=>{const text=note.value.trim();if(text&&!$('feedback').value.includes(text)){$('feedback').value+=($('feedback').value?'\n\n':'')+uiT('第 ')+a.page+uiT(' 页：')+text;dirty();message(uiT('批注已加入学生反馈草稿。'));}};card.append(note,locate,accept,remove);host.append(card);});
}
window.addEventListener('message',event=>{
 const frame=$('originalFrame');if(event.origin!==location.origin||!frame||event.source!==frame.contentWindow)return;
 const data=event.data;if(!data||typeof data!=='object')return;
 if(data.type==='labwise:selection'&&typeof data.quote==='string'&&Number.isInteger(data.page))currentOriginalSelection={quote:data.quote,page:data.page};
 if(data.type==='labwise:select-finding'){const finding=state.report.analysis?.findings.find(f=>f.id===data.finding_id);if(finding){$('finding-'+finding.id)?.scrollIntoView({block:'center',behavior:'smooth'});link(finding,'map');}return;}
 if(data.type==='labwise:reader-error'&&typeof data.message==='string'){showOriginalError(data.message);return;}
 if(data.type==='labwise:reader-ready'){readerReady=true;refreshOutlineSourceMetadata();sendAnchor();$('originalFrame').contentWindow.postMessage({type:'labwise:review-marks',findings:state.report.analysis?.findings||[],reviews:state.report.reviews},location.origin);}
 if(data.type==='labwise:locate-result'&&typeof data.message==='string')message(data.message,data.found===false);
 if(data.type==='labwise:add-annotation'&&typeof data.quote==='string'&&data.quote.trim()&&data.quote.length<=4000&&Number.isInteger(data.page)&&data.page>0&&data.page<=200){
  if(state.busy||state.saving)return message(uiT('请等待当前操作完成后添加批注。'),true);
  const note=window.prompt(data.paragraph_id?uiT('为选中的 Word 原段落添加批注：'):uiT('为第 ')+data.page+uiT(' 页选中的原文添加批注：'));if(!note?.trim())return;
  state.report.annotations??=[];state.report.annotations.push({id:crypto.randomUUID(),page:data.page,quote:data.quote,note:note.trim().slice(0,4000),...(data.paragraph_id?{paragraph_id:data.paragraph_id}:{})});dirty();renderAnnotations();void reveal(null,data.quote,data.page);message(uiT('原文批注已添加，请保存草稿。'));
 }
});

function renderWordCoverage(){
 const host=$('wordCoverage');host.replaceChildren();const a=state.report?.analysis;
 host.hidden=!a?.coverage;if(host.hidden)return;
 const c=a.coverage;host.append(node('b',null,uiT('图表检查 · ')+c.objects.length+uiT(' 个对象')));
 for(const warning of c.warnings||[])host.append(node('p','word-coverage-warning',warning));
 for(const check of a.visual_checks||[]){const object=c.objects.find(o=>o.id===check.object_id);const entry=node('p','muted',check.object_id.replace(/^v/,uiT('图表 '))+' · '+(check.status==='checked'?uiT('已读取'):uiT('需核对'))+' · '+check.summary);entry.onclick=()=>object&&void reveal(object.paragraph_id);host.append(entry);}
}

function downloadBase64Package(pack){const bytes=Uint8Array.from(atob(pack.content),c=>c.charCodeAt(0));download(bytes,pack.filename,pack.content_type);}
$('reviewPackageExport').onclick=safeAction(async()=>{const pack=await api('reports/'+state.report.id+'/export-reviewed');downloadBase64Package(pack);message(uiT('已开始下载 Word 批改包，请查看浏览器下载记录。'));});

document.querySelectorAll('.review-more button').forEach(button=>button.addEventListener('click',()=>{button.closest('details').open=false;}));
