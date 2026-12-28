"""Source-reporting guards and header-bound table quantities, independent of grading."""
import re

VERSION = 'source-claims-statistics-v2'
CORE_LIMIT = 180
ROLE_LIMIT = 140
SCALAR = re.compile(r'^(?:[<>≤≥~≈]?\s*[+\-−]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:[eE][+\-]?\d+)?(?:\s*(?:%|[a-zA-Zµμ°]+(?:/[a-zA-Zµμ]+)?))?|n[./]?a[.]?|n[.]?d[.]?|not\s+(?:measured|detected)|missing|[—–\-])$', re.I)
OWNER = re.compile(r'作者|原文|报告|文中|该文')
RISK = re.compile(r'证明|稳定性?|更耐药|耐药性更|导致|归因|显著|假设|预测|推断|推论|表明|必然|因果|优于')
PROOF = re.compile(r'\b(?:prove[sd]?|proving|proof)\b|证明', re.I)
NEGATION = re.compile(r"\b(?:no|not|never|cannot|can.t|couldn.t|doesn.t|didn.t|without|unable|insufficient|fails?\s+to|failed\s+to)\b|不能|无法|并未|未能|不足以|不代表|不是|不得|不据|不推断|未确认|未核实|没有", re.I)
SOURCE_CLAIM = re.compile(r'\b(?:assum\w*|hypothes\w*|predict\w*|suggest\w*|indicat\w*|conclud\w*|infer\w*|stability|resistan\w*|caus\w*)\b|假设|预测|推断|推论|稳定|耐药|因果', re.I)
STAT_PATTERNS = [
 ('mean_with_se',r'(?:mean|average|均值|平均值?)\s*(?:±|\+/?-|\(|（|with)\s*(?:se|sem|standard error|标准误)(?:\)|）)?'),
 ('standard_error',r'(?:s\.?e\.?m?\.?|(?:standard|std\.?)\s+error(?:\s+of\s+(?:the\s+)?mean)?|标准误(?:差)?)'),
 ('standard_deviation',r'(?:s\.?d\.?|standard\s+deviation|标准差)'),
 ('variance',r'(?:variance|方差)'),
 ('p_value',r'(?:p[\s-]*values?|p值)'),
 ('sample_size',r'(?:n|sample\s+size|样本量)'),
 ('confidence_interval',r'(?:(?:\d+(?:\.\d+)?%\s*)?(?:c\.?i\.?|confidence\s+interval|置信区间))'),
 ('mean',r'(?:mean|average|均值|平均值?)'),
 ('median',r'(?:median|中位数)'),
]
LABELS = {'standard_error':'标准误（SE）','standard_deviation':'标准差（SD）','variance':'方差','p_value':'P值','sample_size':'样本量','confidence_interval':'置信区间','mean':'均值','median':'中位数','mean_with_se':'均值及标准误','measurement':'记录值','ambiguous':'待核对指标','label':'标题或标签'}
PROTECTED_STATISTICS = {'standard_error','standard_deviation','variance','p_value','sample_size','confidence_interval','mean_with_se','ambiguous'}


def asserted_proof(text):
    for match in PROOF.finditer(text):
        lead=re.split(r'[.!?。；;\n]',text[:match.start()])[-1][-65:]
        lead=re.sub(r'\bnot\s+only\b','',lead,flags=re.I)
        if not NEGATION.search(lead):return True
    return False


def negated_proof(text):
    for match in PROOF.finditer(text):
        lead=re.split(r'[.!?。；;\n]',text[:match.start()])[-1][-65:]
        lead=re.sub(r'\bnot\s+only\b','',lead,flags=re.I)
        if NEGATION.search(lead):return True
    return False


def constraints(item):
    source=item['text']
    return {'core_max_characters':CORE_LIMIT,'role_max_characters':ROLE_LIMIT,
            'author_attribution_required':item['category']=='paragraph',
            'source_has_inference_language':bool(SOURCE_CLAIM.search(source)),
            'source_uses_asserted_proof':item['category']=='paragraph' and asserted_proof(source)}


def summary_errors(entry,item):
    core=entry['core_summary'];role=entry['section_role'];errors=[]
    if len(core)>CORE_LIMIT:errors.append('core_too_long')
    if len(role)>ROLE_LIMIT:errors.append('role_too_long')
    if item['category']=='paragraph':
        for name,text in [('core',core),('role',role)]:
            if not OWNER.search(text):errors.append(name+'_missing_source_attribution')
            # Attribution elsewhere cannot license a new unqualified scientific claim.
            for clause in re.split(r'[。；;！？!\n]',text):
                if RISK.search(clause) and not OWNER.search(clause) and not NEGATION.search(clause):errors.append(name+'_unattributed_inference')
        if asserted_proof(item['text']) and not asserted_proof(core+'；'+role):
            errors.append('source_proof_rhetoric_missing')
        if not asserted_proof(item['text']) and asserted_proof(core+'；'+role):errors.append('unsupported_proof_claim')
        if asserted_proof(item['text']) and not negated_proof(item['text']) and negated_proof(core):errors.append('source_proof_negation_changed')
    elif item['category']=='reference':
        title=re.search(r'\(\d{4}[a-z]?\)\.\s*(.+?)(?:\.\s|$)',item['text'],re.S)
        if '综述' in core+role and (not title or not re.search(r'\breview\b|综述',title[1],re.I)):errors.append('unsupported_reference_type')
        for clause in re.split(r'[。；;]',core+'；'+role):
            if re.search(r'正文|引言|讨论',clause) and re.search(r'引用|来源|出处',clause) and not NEGATION.search(clause):errors.append('unverified_in_text_citation')
    return list(dict.fromkeys(errors))


def validation(item):
    return {'version':VERSION,'state':'passed','checks':['length','source_attribution','inference_scope','source_proof_language','reference_scope'],'source_constraints':constraints(item)}


def context_errors(meaning,role,evidence_text):
    errors=[]
    for text in (meaning,role):
        for clause in re.split(r'[。；;！？!\n]',text):
            if RISK.search(clause) and not OWNER.search(clause) and not NEGATION.search(clause):errors.append('unattributed_context_inference')
            if not NEGATION.search(clause) and re.search(r'(?:为|表示|代表|作为|是).{0,8}(?:标准误|标准差|方差|P值|\bSE\b|\bSD\b|\bSEM\b)',clause,re.I):errors.append('context_relabels_statistic')
    if asserted_proof(meaning+'；'+role) and not asserted_proof(evidence_text):errors.append('unsupported_context_proof')
    return list(dict.fromkeys(errors))


def statistic_label(text):
    label=text.strip().rstrip(':：')
    for kind,pattern in STAT_PATTERNS:
        if re.fullmatch(pattern+r'(?:\s*[\[(（][^\])）]*[\])）])?',label,re.I):return kind
    return None


def enrich_tables(layout):
    """Classify from explicit row/column labels, never from a numeric value."""
    tables={t['table_id']:t['rows'] for t in layout.get('tables',[])}
    positions={}
    for i in layout['items']:
        if i['category']=='table_cell':positions.setdefault((i['table_id'],i['row'],i['column']),[]).append(i)
    for item in layout['items']:
        if item['category']!='table_cell':continue
        rows=tables.get(item['table_id'],[]);r=item['row']-1;c=item['column']-1
        row_label=item.get('row_label','');column_label='';column_kind=None;column_position=None
        for n in range(min(r,len(rows))-1,-1,-1):
            if c>=len(rows[n]):continue
            label=rows[n][c].strip()
            if not label or SCALAR.fullmatch(label):continue
            column_label=label;column_kind=statistic_label(label);column_position=(n+1,c+1)
            break
        row_kind=statistic_label(row_label) if c>0 else None
        kinds={kind for kind in (row_kind,column_kind) if kind}
        scalar=bool(SCALAR.fullmatch(item['text'].strip()))
        kind='label' if not scalar else next(iter(kinds)) if len(kinds)==1 else 'ambiguous' if len(kinds)>1 else 'measurement'
        evidence=[]
        for pos in ([(r+1,1)] if row_kind else [])+([column_position] if column_kind else []):
            for original in positions.get((item['table_id'],*pos),[]):
                evidence.append({'paragraph_id':original['paragraph_id'],'quote':original['text'],'source_text':original['text']})
        item.update(quantity_kind=kind,quantity_label=LABELS[kind],quantity_evidence=evidence,column_label=column_label)
    return layout


def table_draft(item):
    kind=item.get('quantity_kind','measurement');label=LABELS[kind];value=item['text']
    position=f"表{item['table_id'][1:]}第{item['row']}行第{item['column']}列"
    row=item.get('row_label','');column=item.get('column_label','')
    description=f'{label}：{value}'
    if kind!='label' and (row or column):description+='（'+('行：'+row[:24]+'；' if row else '')+('列：'+column[:24] if column else '')+'）'
    core=position+'，'+description
    if len(core)>140:core=core[:139]+'…'
    roles={
        'standard_error':'原表以SE记录均值估计的不确定性；此处是统计量，不是原始观测、基线尺寸或抑制效果。',
        'standard_deviation':'保留原表标准差这一离散统计量；不能将其读作原始观测值或基线尺寸。',
        'variance':'保留原表方差这一离散统计量；不能将其读作原始观测值或基线尺寸。',
        'p_value':'保留原表P值，定位差异分析所引用的统计结果，不补造检验类型或因果结论。',
        'sample_size':'标识原表样本量或计数，不能将其读作测量结果或误差大小。',
        'confidence_interval':'保留原表置信区间，与单次观测、均值和误差统计量分别核对。',
        'mean_with_se':'原表同时标注均值和SE；分别核对中心值与均值估计的不确定性，不合并为单次观测。',
        'mean':'保留原表均值记录；其来源和特殊记录含义结合原表与正文说明核对。',
        'median':'保留原表中位数记录；其来源和特殊记录含义结合原表与正文说明核对。',
        'ambiguous':'原表行列出现不同统计标签，暂保留数值和位置，待核对指标归属。',
        'label':'标识原表指标、组别或记录行，连接其对应的观测与统计汇总。',
        'measurement':'保留原始记录及行列归属；特殊含义以可定位的原文说明为准。',
    }
    return core,roles[kind]


def table_validation(item):
    return {'version':VERSION,'state':'needs_review' if item.get('quantity_kind')=='ambiguous' else 'passed','kind':item.get('quantity_kind','measurement'),
            'row':item['row'],'column':item['column'],'table_id':item['table_id'],
            'evidence':item.get('quantity_evidence',[])}
