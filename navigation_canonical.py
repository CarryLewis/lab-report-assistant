"""Program-owned source scope, bibliography role and verbatim evidence selection."""
import re
import navigation_quality as quality

VERSION = 'navigation-canonical-v1'
EVIDENCE_VERSION = 'source-evidence-v1'
REFERENCE_ROLE = '列出此项资料的作者、年份和出处，构成参考文献条目，供读者追溯。'
CHINESE = re.compile(r'[\u3400-\u9fff]')


def evidence_options(pid,text,limit=2000):
    result=[];start=0
    while start<len(text):
        end=min(len(text),start+limit)
        if end<len(text):
            # Avoid a final option containing only a dangling word or punctuation.
            tail=min(200,limit//4)
            if len(text)-end<tail:end=len(text)-tail
            floor=start+(end-start)//2
            split=max(text.rfind(ch,floor,end) for ch in ('。','.',';','；',' ','\n'))
            if split>=floor:end=split+1
        if text[start:end].strip():
            result.append({'evidence_id':f'{pid}:q{limit}:{len(result)}','paragraph_id':pid,'start':start,'end':end,'quote':text[start:end],'offset_unit':'unicode_codepoint'})
        start=end
    return result


def source_evidence(pid,text,entry,limit=2000):
    options=evidence_options(pid,text,limit)
    if not options:return None
    eid=entry.get('evidence_id')
    if eid is not None:
        if not isinstance(eid,str):return None
        return next((o for o in options if o['evidence_id']==eid),None)
    # A short target has only one complete, source-owned excerpt. No model copy
    # is needed, including when a legacy response altered its spelling.
    if len(text)<=limit:return options[0]
    return None


def scope(text,prefix):
    parts=re.split(r'([。；;！？!\n])',text.strip())
    return ''.join((prefix+part if part.strip() and not quality.OWNER.search(part) else part) if n%2==0 else part for n,part in enumerate(parts))


def prepare(entry,item):
    if not isinstance(entry,dict):return entry
    core=entry.get('core_summary');raw_role=entry.get('section_role');role=raw_role;changes=[]
    if not isinstance(core,str) or not core.strip() or not CHINESE.search(core):return entry
    if item['category']=='paragraph':
        if not isinstance(role,str) or not role.strip() or not CHINESE.search(role):return entry
        owned_core=scope(core,'作者论述：');owned_role=scope(role,'原文中的作用：')
        if owned_core!=core:changes.append('core_source_scope')
        if owned_role!=role:changes.append('role_source_scope')
        core=owned_core;role=owned_role
        # Preserve an explicitly present source rhetorical claim without deciding
        # whether its scientific argument is correct, or reversing a model denial.
        if quality.asserted_proof(item['text']) and not quality.asserted_proof(core+'；'+role) and not quality.negated_proof(core):
            cue=next(m.group() for m in quality.PROOF.finditer(item['text']) if quality.asserted_proof(item['text'][:m.end()]))
            role+=' 原文相关措辞：“'+cue+'”；此处为作者论述。';changes.append('source_proof_rhetoric')
    elif item['category']=='reference':
        role=REFERENCE_ROLE
        if role!=raw_role:changes.append('reference_role_not_citation_judgment')
    else:return entry
    chosen=source_evidence(item['paragraph_id'],item['text'],entry)
    if not chosen:return {**entry,'quote':None}
    out={'paragraph_id':item['paragraph_id'],'core_summary':core,'section_role':role,'quote':chosen['quote'],
         'source_evidence':{'version':EVIDENCE_VERSION,**{k:chosen[k] for k in ('evidence_id','paragraph_id','start','end','offset_unit')}},
         'normalization':{'version':VERSION,'changes':changes,'evidence_selection':'source_owned'}}
    if item['category']=='reference':out['reference_citation_status']='not_assessed'
    if entry.get('quote')!=chosen['quote'] and isinstance(entry.get('quote'),str):
        out['normalization']['model_quote_not_used']=entry['quote'][:2000]
    if core!=entry.get('core_summary'):out['normalization']['original_core']=entry['core_summary'][:280]
    if role!=raw_role and isinstance(raw_role,str):out['normalization']['original_role']=raw_role[:240]
    return out


def prepare_batch(output,items):
    if not isinstance(output,dict) or not isinstance(output.get('paragraph_summaries'),list):return output
    targets={i['paragraph_id']:i for i in items};entries=[]
    for entry in output['paragraph_summaries']:
        pid=entry.get('paragraph_id') if isinstance(entry,dict) else None
        if isinstance(pid,str) and pid in targets:entries.append(prepare(entry,targets[pid]))
        else:entries.append(entry)
    return {'paragraph_summaries':entries}


def prepare_context(output):
    if not isinstance(output,dict) or not isinstance(output.get('table_interpretations'),list):return output
    entries=[]
    for entry in output['table_interpretations']:
        if not isinstance(entry,dict):entries.append(entry);continue
        meaning=entry.get('meaning');role=entry.get('section_role')
        if not isinstance(meaning,str) or not CHINESE.search(meaning) or not isinstance(role,str) or not CHINESE.search(role):entries.append(entry);continue
        owned_meaning=scope(meaning,'原文说明：');owned_role=scope(role,'原文中的作用：')
        entries.append({**{k:entry.get(k) for k in ('group_id','paragraph_ids','evidence')},'meaning':owned_meaning,'section_role':owned_role,
                        'normalization':{'version':VERSION,'source_scope':'provided_report','original_meaning':meaning[:120],'original_role':role[:160]}})
    return {'table_interpretations':entries}


def evidence_valid(evidence,pid,text,quote):
    if not isinstance(evidence,dict) or evidence.get('version')!=EVIDENCE_VERSION or evidence.get('paragraph_id')!=pid or evidence.get('offset_unit')!='unicode_codepoint':return False
    start=evidence.get('start');end=evidence.get('end')
    if type(start) is not int or type(end) is not int or not 0<=start<end<=len(text):return False
    return text[start:end]==quote and any(o['evidence_id']==evidence.get('evidence_id') and o['start']==start and o['end']==end for o in evidence_options(pid,text))
