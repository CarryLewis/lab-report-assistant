'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const src=fs.readFileSync('teacher-live.js','utf8'),ctx=vm.createContext({window:{}});
vm.runInContext(src.split('/* BEGIN DOCUMENT OUTLINE */')[1].split('/* END DOCUMENT OUTLINE */')[0],ctx);
const {build,audit,readSummaries,markdown}=ctx.window.LabwiseOutline;
const r={source_sha256:'a'.repeat(64),filename:'fictional.docx',scores:{method:20},reviews:{'1':'accepted'},annotations:[{id:'a1',note:'Keep teacher work'}],suggestion_edits:{'1':'Keep confirmed feedback'},paragraphs:[
 {id:'p1',text:'Introduction'}, {id:'p2',text:'A long background explanation. The purpose near the end is to compare two fictional materials.'},
 {id:'p3',text:'Method'}, {id:'p4',text:'The fictional observations were recorded in a notebook.'}],analysis:{outline:[],claims:[],findings:[]}};
const rec=(id,section,core,role,quote)=>({schema_version:'zh-paragraph-summary-v1',paragraph_id:id,section_id:section,core_summary:core,section_role:role,quote,source_sha256:r.source_sha256,source_text:r.paragraphs.find(p=>p.id===id).text,generator:'fictional-test',review_status:'draft'});
r.teacher_maps={outline:[{title:'Introduction',paragraph_ids:['p1','p2'],paragraph_summaries:[rec('p2','p1','介绍背景并提出比较两种虚构材料的研究目的。','从研究背景收束到具体研究问题。','The purpose near the end is to compare two fictional materials.')]},{title:'Method',paragraph_ids:['p3','p4'],paragraph_summaries:[rec('p4','p3','将虚构观察记录在笔记本中。','交代数据的记录方式。','observations were recorded in a notebook.')]}]};
const before=JSON.stringify(r),tree=build(r),leaf=tree.children[0].children[0];
assert.equal(leaf.title,'介绍背景并提出比较两种虚构材料的研究目的。');assert.ok(!leaf.title.includes('A long background'));
assert.equal(leaf.section_role,'从研究背景收束到具体研究问题。');assert.equal(leaf.quote,'The purpose near the end is to compare two fictional materials.');assert.equal(leaf.paragraph_ids[0],'p2');
assert.equal(tree.coverage.state,'complete');assert.equal(tree.coverage.summaries.state,'complete');assert.equal(tree.coverage.summaries.body.covered,2);assert.equal(JSON.stringify(r),before);
assert.ok(markdown(tree).includes('段落作用：从研究背景收束到具体研究问题。'));
const check=(change,reason)=>{const copy=structuredClone(r);change(copy);const t=build(copy);assert.equal(t.coverage.state,'complete','Invalid semantic data must not remove the source');assert.equal(t.coverage.summaries.state,'partial');assert.ok(t.coverage.summaries.invalid.some(i=>i.reason===reason));assert.equal(t.children[0].children[0].summary,undefined);};
const first=x=>x.teacher_maps.outline[0].paragraph_summaries[0];
check(x=>first(x).source_sha256='stale','source_changed');
check(x=>first(x).source_text+='Changed suffix','source_changed');
check(x=>first(x).quote='An invented quote','unlocated_evidence');
check(x=>first(x).section_role='','missing_chinese_role');
check(x=>first(x).core_summary='Only English','missing_chinese_core');
check(x=>first(x).section_id='p3','section_changed');
check(x=>x.teacher_maps.outline[0].paragraph_summaries.push(structuredClone(first(x))),'duplicate_summary');
const missing=structuredClone(r);missing.teacher_maps.outline[0].paragraph_summaries=[];
assert.equal(build(missing).coverage.summaries.covered,1);assert.equal(build(missing).coverage.summaries.missing[0],'p2');
const damaged=structuredClone(tree);damaged.children[0].children=[];
assert.equal(audit(r,damaged).summaries.total,2,'Missing nodes must not shrink the summary denominator');assert.equal(audit(r,damaged).summaries.covered,1);assert.equal(audit(r,damaged).summaries.missing[0],'p2');
const headingRecord=structuredClone(r);headingRecord.teacher_maps.outline[0].paragraph_summaries.push(rec('p1','p1','引言标题','划分章节','Introduction'));
assert.ok(build(headingRecord).coverage.summaries.invalid.some(i=>i.reason==='not_a_paragraph'));
const custom=structuredClone(r);custom.map_edits={'outline:p2':'教师修改过的导航标题'};
assert.equal(build(custom).children[0].children[0].title,'教师修改过的导航标题');assert.equal(build(custom).children[0].children[0].section_role,leaf.section_role);
assert.equal(readSummaries(r).summaries.size,2);
console.log('Chinese cores and section roles, full-source binding, evidence links, missing/stale/duplicate summaries, fixed denominators, Markdown and teacher-state preservation passed.');

// A successful regeneration uses its own generated namespace; stored teacher navigation remains intact.
const regenerated=structuredClone(r);regenerated.navigation_analysis={paragraph_summaries:[{...r.teacher_maps.outline[0].paragraph_summaries[0],core_summary:'重新生成后的中文核心内容。'},r.teacher_maps.outline[1].paragraph_summaries[0]],source_metadata:{tableByParagraph:{}}};
const retained=JSON.stringify(regenerated.teacher_maps);assert.equal(build(regenerated).children[0].children[0].title,'重新生成后的中文核心内容。');assert.equal(JSON.stringify(regenerated.teacher_maps),retained);

// Context evidence remains source-bound, including legacy reviewed records without source_text.
const evidence={paragraph_id:'p4',quote:'recorded in a notebook.',source_text:r.paragraphs[3].text};
for(const savedSource of [true,false]){
 const x=structuredClone(r),e=structuredClone(evidence);if(!savedSource)delete e.source_text;
 first(x).context_evidence=[e];assert.equal(build(x).coverage.summaries.state,'complete');
}
check(x=>first(x).context_evidence=[{...evidence,quote:'Invented context'}],'unlocated_context_evidence');
check(x=>first(x).context_evidence=[{...evidence,paragraph_id:'private-note'}],'unlocated_context_evidence');
check(x=>first(x).context_evidence=[{...evidence,source_text:'stale source'}],'unlocated_context_evidence');
check(x=>first(x).context_evidence=[],'unlocated_context_evidence');

// New validation metadata cannot present a failed check as a ready summary;
// legacy source-reviewed records remain readable without retroactive certification.
check(x=>first(x).semantic_validation={version:'source-claims-statistics-v1',state:'failed'},'unvalidated_semantics');
check(x=>first(x).table_semantics={version:'source-claims-statistics-v1',state:'passed',kind:'standard_error',evidence:[{paragraph_id:'p4',quote:'recorded in a notebook.',source_text:'stale'}]},'unvalidated_table_semantics');
const certified=structuredClone(r);first(certified).semantic_validation={version:'source-claims-statistics-v1',state:'passed'};assert.equal(build(certified).coverage.summaries.state,'complete');
const pendingContext=structuredClone(regenerated);pendingContext.navigation_analysis.table_context_check={state:'partial'};assert.equal(build(pendingContext).coverage.summaries.state,'partial');assert.equal(build(pendingContext).coverage.state,'complete');
const pendingQuality=structuredClone(regenerated);pendingQuality.navigation_analysis.semantic_check={state:'partial'};assert.equal(build(pendingQuality).coverage.summaries.state,'partial');

// Program-selected evidence uses Unicode codepoint offsets; stale/cross-target selections stay pending.
const selected=structuredClone(r),record=first(selected);record.quote=record.source_text;
record.semantic_validation={version:'source-claims-statistics-v2',state:'passed'};
record.source_evidence={version:'source-evidence-v1',offset_unit:'unicode_codepoint',paragraph_id:'p2',start:0,end:[...record.source_text].length};
assert.equal(build(selected).coverage.summaries.state,'complete');
const wrongSelection=structuredClone(selected);first(wrongSelection).source_evidence.paragraph_id='p4';assert.ok(build(wrongSelection).coverage.summaries.invalid.some(e=>e.reason==='unlocated_source_selection'));
const emoji=structuredClone(selected);emoji.paragraphs[1].text='😀 '+emoji.paragraphs[1].text;first(emoji).source_text=emoji.paragraphs[1].text;first(emoji).quote=emoji.paragraphs[1].text;first(emoji).source_evidence.end=[...emoji.paragraphs[1].text].length;assert.equal(build(emoji).coverage.summaries.state,'complete');
const wrongOffset=structuredClone(emoji);first(wrongOffset).source_evidence.start=1;assert.ok(build(wrongOffset).coverage.summaries.invalid.some(e=>e.reason==='unlocated_source_selection'));
