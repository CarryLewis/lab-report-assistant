"""Entirely fictional 106-anchor/100-summary case matching the accepted shape, not its text."""
import hashlib
import io
import json
import sys
import tempfile
import zipfile
from pathlib import Path
from unittest.mock import patch
from xml.sax.saxutils import escape
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import navigation_analysis as nav
import navigation_canonical as canonical

EXPECTED={'positions':106,'summaries':100,'sections':5,'paragraph':12,'reference':11,'table_cell':66,'caption':7,'object':4,'standard_error':6,'p_value':1,'control_records':11}

def document():
    def p(t):return '<w:p><w:r><w:t xml:space="preserve">'+escape(t)+'</w:t></w:r></w:p>'
    def obj():return '<w:p><w:r><w:drawing/></w:r></w:p>'
    def table(extra):
        rows=[['Recorded width (mm)'],['','Paper A','Paper B','Blank control'],['Trial 1','31','40','8'],['Trial 2','33','42','8'],['Trial 3','33','42','8']]+extra
        return '<w:tbl>'+''.join('<w:tr>'+''.join('<w:tc>'+p(c)+'</w:tc>' for c in row)+'</w:tr>' for row in rows)+'</w:tbl>'
    body=p('A fictional classroom report comparing two paper materials')
    body+=p('Introduction')+p('Fictional background describes why paper wetting is compared.')+p('Paper A and Paper B are fictional materials. Their structures may differ.')+p('The paragraph begins with background. Its final research purpose is to compare recorded wetting widths.')
    body+=p('Method')+p('The report lists fictional paper samples, holders and a record sheet.')+p('The author records three trials for each group and a blank control without specifying extra repeats.')
    body+=p('Result')+''.join(obj()+p('(Fig.'+str(n)+')') for n in range(1,4))
    body+=table([])+p('(Table 1)')+p('Table 1 and figures 1 to 3 present the original records.')+p('The author puts the records into a summary table with means and SE.')
    extra=[['average','32.333','41.333','8'],['SE','0.5','0.7','0']]
    body+=table(extra)+p('(Table 2)')+obj()+p('(Fig.4)')+p('Table 3 reports the comparison P value.')
    body+=table(extra+[['P value','0.021','']])+p('(Table 3)')
    body+=p('Discussion')+p('No wet area was observed for the blank control. The recorded 8 mm denotes holder width, not a wet area.')+p('The author suggests that a lower SE implies greater stability, an interpretation of the author.')+p('The author claims that the reported P value proves a difference between the samples.')+p('The author claims these findings prove the hypothesis about the fictional materials.')
    body+=p('Reference list')+''.join(p(f'FictionalAuthor{n}, A. (20{10+n}).\u00a0Fictional recording topic {n}. Archive.test. https://example.test/topic/{n}/.') for n in range(1,12))
    output=io.BytesIO()
    with zipfile.ZipFile(output,'w') as z:z.writestr('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+body+'</w:body></w:document>')
    return output.getvalue()


def provider(items,*_):
    out=[]
    for i in items:
        core='说明材料背景与比较记录。';role='交代本段与前后章节的联系。'
        if 'research purpose' in i['text']:core='在段落末尾提出比较两种纸材料记录宽度的研究目的。'
        if 'lower SE' in i['text']:core='较小SE被解释为更高稳定性。';role='解释稳定性差异。'
        if 'prove' in i['text']:core='作者认为记录支持研究判断。';role='回应研究假设。'
        if i['category']=='reference':core='虚构记录主题的文献条目。';role='为正文中的相关论述提供来源。'
        out.append({'paragraph_id':i['paragraph_id'],'core_summary':core,'section_role':role,'quote':'Wrong spelling, year 2099 and archive.invalid!'})
    return {'paragraph_summaries':out,'scores':{'methods':0},'reviews':{'1':'rejected'},'feedback':'MUST NOT COPY'}


def table_provider(layout,groups,*_):
    note=next(i for i in layout['items'] if i['text'].startswith('No wet area'))
    eid=canonical.evidence_options(note['paragraph_id'],note['text'],600)[0]['evidence_id'];entries=[]
    for g in groups:
        ids=[c['paragraph_id'] for c in g['cells'] if c['column_label']=='Blank control']
        if ids:entries.append({'group_id':g['group_id'],'paragraph_ids':ids,'meaning':'对照值记录的是托架宽度基线，并非湿区范围。','section_role':'澄清基线记录含义。','evidence':[{'evidence_id':eid}]})
    return {'table_interpretations':entries}


def rendered_fixture():
    import word_source
    raw=document();r={'id':'fictional-regression','filename':'fictional.docx','source_sha256':hashlib.sha256(raw).hexdigest(),'paragraphs':word_source.extract(raw)['paragraphs'],'analysis':{'outline':[],'claims':[]}}
    with tempfile.TemporaryDirectory() as d:
        root=Path(d);(root/'sources').mkdir();(root/'sources'/(r['id']+'.bin')).write_bytes(raw)
        with patch.object(nav,'request_batch',side_effect=provider),patch.object(nav,'request_table_context',side_effect=table_provider):r['navigation_analysis']=nav.generate(r,{'model':'offline-fictional'},'offline',None,root)
    r.update(scores={'methods':20},reviews={'1':'accepted'},suggestion_edits={'1':'Keep confirmed feedback'},annotations=[{'id':'a1','note':'Keep annotation'}],feedback='Keep feedback',notes='Keep note')
    return r

if __name__=='__main__':print(json.dumps(rendered_fixture(),ensure_ascii=False))
