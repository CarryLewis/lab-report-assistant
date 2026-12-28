const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('teacher-live.js','utf8');const context=vm.createContext({window:{}});
vm.runInContext(source.split('/* BEGIN DOCUMENT OUTLINE */')[1].split('/* END DOCUMENT OUTLINE */')[0],context);
const {build,markdown}=context.window.LabwiseOutline;
const r={filename:'test.pdf',paragraphs:[
 {id:'p1',text:'Testing two diagnostic methods in a fictional experiment'},
 {id:'p2',text:'1. Introduction'},{id:'p3',text:'1.1 Aim'},{id:'p4',text:'Compare two diagnostic methods.'},
 {id:'p5',text:'1.2 Background'},{id:'p6',text:'Method A is convenient.'},
 {id:'p7',text:'2. Methods'},{id:'p8',text:'2.1 Sampling'},{id:'p9',text:'A sample was collected.'},
 {id:'p10',text:'2.2 Staining'},{id:'p11',text:'2.2.1 Preparation'},{id:'p12',text:'The sample was stained.'}],
 analysis:{outline:[],claims:[
 {title:'Compare diagnostic performance',paragraph_ids:['p4']},
 {title:'A convenient method',paragraph_ids:['p6']},
 {title:'Sampling and staining process',paragraph_ids:['p9','p12']}],findings:[{title:'Criticism must not be a table of contents entry'}]}};
const tree=build(r);
assert.equal(tree.sections,7);assert.equal(tree.claims,3);assert.equal(tree.children.length,2);
assert.equal(tree.children[0].children[0].children.find(n=>n.kind==='claim').title,'Compare diagnostic performance');
assert.equal(tree.children[1].children.at(-1).title,'Sampling and staining process'); // Spans subsections: attach at common parent.
assert.equal(tree.children[1].children[1].children[0].title,'2.2.1 Preparation');
const md=markdown(tree);assert.ok(md.includes('### 1.1 Aim\n- Compare diagnostic performance'));assert.ok(!md.includes('Criticism'));assert.ok(md.indexOf('- Sampling and staining process')>md.indexOf('## 2. Methods'));assert.ok(md.indexOf('- Sampling and staining process')<md.indexOf('### 2.1 Sampling'));
r.map_edits={'outline:p3':'Research objective','claims:p4':'Edited claim'};assert.equal(build(r).children[0].children[0].title,'Research objective');assert.ok(markdown(build(r)).includes('Edited claim'));
const flat=build({filename:'no-headings.pdf',paragraphs:[{id:'p1',text:'An ordinary opening sentence.'},{id:'p2',text:'Another paragraph.'}],analysis:{outline:[{title:'Overview',paragraph_ids:['p1']}],claims:[{title:'A real point',paragraph_ids:['p2']},{title:'Bad reference',paragraph_ids:['missing']}]}});
assert.equal(flat.sections+flat.groups,1);assert.equal(flat.claims,1);assert.equal(flat.children[0].children.find(n=>n.kind==='claim').title,'A real point');
assert.equal(context.window.LabwiseOutline.heading({text:'180 minutes'}),null);assert.equal(context.window.LabwiseOutline.heading({text:'0.10'}),null);assert.equal(context.window.LabwiseOutline.heading({text:'0.53'}),null);
assert.equal(build({filename:'empty.pdf',paragraphs:[]}).sections,0);
console.log('Document heading hierarchy, common-parent arguments, Markdown, edits and invalid-reference handling passed.');

// Reproduce the partial-heading + old model-output failure without student material.
const api=context.window.LabwiseOutline;
const fixture={filename:'fictional.docx',revision:17,scores:{methods:20},annotations:[{id:'a1',paragraph_id:'p4',note:'Keep this comment'}],
 reviews:{'1':'accepted','2':'rejected'},suggestion_edits:{'1':'Teacher-confirmed feedback'},feedback:'Keep feedback',notes:'Keep private notes',teacher_maps:{},
 paragraphs:[
  {id:'p1',text:'A fictional report title that is sufficiently long to be a document title'},
  {id:'p2',text:'Introduction'},
  {id:'p3',text:'Context and background. Second sentence.'},
  {id:'p4',text:'A comparison of two fictional materials.'},
  {id:'p5',text:'The study aims to compare the two materials.'},
  {id:'p6',text:'Method'},
  {id:'p7',text:'Required tools: a ruler and paper.'},
  {id:'p8',text:'The fictional measurements were recorded.'},
  {id:'p9',text:'Result'},
  {id:'p10',text:'[Word object v1]',object_only:true,object_ids:['v1']},
  {id:'p11',text:'(Fig.1)'},
  {id:'p12',text:'Table heading'}, {id:'p13',text:'23'},
  {id:'p14',text:'(Table 1)'}, {id:'p15',text:'The observed measurements are listed in the table.'},
  {id:'p16',text:'Additional numerical comparisons follow.'},
  {id:'p17',text:'Discussion'}, {id:'p18',text:'This study has a small sample.'},
  {id:'p19',text:'Reference list'}, {id:'p20',text:'Fictional Author (2026). Fictional reference.'}],
 word_source:{objects:[{id:'v1',paragraph_id:'p10'}]},
 analysis:{outline:[
  {title:'Title',paragraph_ids:['p1']}, {title:'Intro',paragraph_ids:['p2','p3','p4','p5']},
  {title:'Methods',paragraph_ids:['p6','p7','p8']}, {title:'Results',paragraph_ids:['p9','p10','p11','p12','p13','p14','p15']},
  {title:'Additional comparisons',paragraph_ids:['p16']},
  {title:'Discussion',paragraph_ids:['p17','p18']}, {title:'References',paragraph_ids:['p19','p20']}],
 claims:[{title:'Sample limitation',paragraph_ids:['p18']}],findings:[{title:'Must not become a navigation entry'}]}};
const metadata={tableByParagraph:{p12:'t1',p13:'t1'}},saved=JSON.stringify(fixture),complete=build(fixture,metadata);
assert.equal(JSON.stringify(fixture),saved,'Building and auditing navigation must not mutate the report or teacher work');
assert.equal(complete.sections,5);assert.equal(complete.groups,1);assert.equal(complete.claims,1);
assert.deepEqual(Array.from(complete.children,n=>n.title),['Introduction','Method','Result','Discussion','Reference list']);
assert.deepEqual(Array.from(complete.children[0].children,n=>n.paragraph_ids[0]),['p3','p4','p5']);
assert.equal(complete.children[0].children[0].title,'Context and background. Second sentence.');
assert.equal(complete.coverage.state,'complete');assert.equal(complete.coverage.covered,20);assert.equal(complete.coverage.headings.covered,5);
assert.equal(complete.coverage.categories.table_cell.total,2);assert.equal(complete.coverage.objects.covered,1);assert.equal(complete.coverage.categories.reference.total,1);
const resultSection=complete.children[2];assert.equal(resultSection.children.find(n=>n.kind==='table').children.length,2);
assert.ok(!markdown(complete).includes('Must not become a navigation entry'));
assert.ok(markdown(complete).includes('Additional numerical comparisons follow.'));
// Verify the checker independently by damaging an already-built tree.
const damaged=structuredClone(complete);damaged.children[0].children.splice(1,1);
const missing=api.audit(fixture,damaged);assert.equal(missing.state,'partial');assert.equal(missing.missing[0],'p4');
const duplicate=structuredClone(complete);duplicate.children[0].children.push(structuredClone(duplicate.children[0].children[0]));
assert.equal(api.audit(fixture,duplicate).duplicates[0],'p3');
const lostHeading=structuredClone(complete);lostHeading.children=lostHeading.children.filter(n=>n.paragraph_ids[0]!=='p6');
assert.equal(api.audit(fixture,lostHeading).headings.missing[0],'p6');
const invalid=structuredClone(fixture);invalid.analysis.claims.push({title:'Invented location',paragraph_ids:['missing']});
assert.equal(build(invalid,metadata).coverage.state,'partial');assert.equal(build(invalid,metadata).coverage.invalid_model_refs[0],'missing');
const absentObject=structuredClone(fixture);absentObject.word_source.objects.push({id:'v99',paragraph_id:'absent'});
assert.equal(build(absentObject,metadata).coverage.objects.missing[0],'v99');
const scan=build({paragraphs:[{id:'p1',text:'Scanned page',visual_only:true}]});assert.equal(scan.coverage.state,'partial');assert.equal(scan.coverage.unreadable[0],'p1');
assert.equal(build({paragraphs:[]}).coverage.state,'partial');
// A model summary spanning several real sections cannot replace their hierarchy.
const spanning=structuredClone(fixture);spanning.analysis.outline.push({title:'Overbroad summary',paragraph_ids:['p4','p7']});
assert.ok(!markdown(build(spanning,metadata)).includes('Overbroad summary'));
const custom=structuredClone(fixture);custom.map_edits={'outline:p3':'Teacher paragraph title','outline:p6':'Teacher method title'};
assert.equal(build(custom,metadata).children[0].children[0].title,'Teacher paragraph title');assert.equal(build(custom,metadata).children[1].title,'Teacher method title');
assert.equal(api.heading({text:'Methods:'}).title,'Methods:');assert.equal(api.heading({text:'材料与方法'}).level,1);
// Table labels styled as headings must remain cells, never create sections.
const styledCells=structuredClone(fixture);styledCells.paragraphs.find(p=>p.id==='p12').heading=true;
assert.equal(build(styledCells,metadata).sections,5);
const onlyModel={paragraphs:[{id:'p1',text:'An opening paragraph without a formal heading.'},{id:'p2',text:'More source evidence.'}],analysis:{outline:[{title:'Model group',paragraph_ids:['p2','p1']}],claims:[]}};
const modelTree=build(onlyModel);assert.equal(modelTree.coverage.state,'complete');assert.equal(modelTree.children[0].paragraph_ids[0],'p1');assert.equal(modelTree.paragraphs,2);
console.log('Partial headings, paragraph coverage, source tables, model groups, damaged-tree detection and teacher-work preservation passed.');
