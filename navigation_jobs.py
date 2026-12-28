"""Durable navigation-only jobs. Apply against the latest report, never a stale grading copy."""
import json
import os
import uuid
import navigation_analysis as nav


def init_schema(c):
    c.execute('''CREATE TABLE IF NOT EXISTS navigation_jobs (
        report_id TEXT PRIMARY KEY, run_id TEXT NOT NULL, state TEXT NOT NULL,
        source_signature TEXT NOT NULL, created TEXT NOT NULL, updated TEXT NOT NULL,
        error TEXT, owner_pid INTEGER)''')


def job_view(row):
    return {k:row[k] for k in ('run_id','state','updated','error')}


def enqueue(c,report,*,regenerate=False):
    import pilot_backend as b
    if report.get('sample') or report.get('archived'):return False
    current=c.execute('SELECT * FROM navigation_jobs WHERE report_id=?',(report['id'],)).fetchone()
    if current and current['state'] in ('queued','running','blocked'):return False
    if not regenerate and (report.get('navigation_analysis') or {}).get('coverage',{}).get('state')=='complete':return False
    stamp=b.now();state='queued' if b.KEY else 'blocked';error=None if b.KEY else '请先在设置中连接分析服务，中文大纲将随后自动生成。'
    run_id=uuid.uuid4().hex;signature=nav.source_signature(report)
    if regenerate:b.snapshot(c,report);report['revision']+=1
    c.execute('INSERT OR REPLACE INTO navigation_jobs VALUES (?,?,?,?,?,?,?,?)',(report['id'],run_id,state,signature,stamp,stamp,error,None))
    report['navigation_job']={'run_id':run_id,'state':state,'updated':stamp,'error':error};b.persist(c,report)
    import auto_analysis
    auto_analysis._wake.set()
    return True


def resume_blocked(c):
    import pilot_backend as b
    if not b.KEY:return
    for row in c.execute("SELECT * FROM navigation_jobs WHERE state='blocked'").fetchall():
        r=b.get_report(c,row['report_id']);stamp=b.now()
        c.execute("UPDATE navigation_jobs SET state='queued',error=NULL,updated=? WHERE report_id=?",(stamp,r['id']))
        r['navigation_job']={'run_id':row['run_id'],'state':'queued','updated':stamp,'error':None};b.persist(c,r)


def recover(c):
    import pilot_backend as b
    for row in c.execute("SELECT * FROM navigation_jobs WHERE state='running'").fetchall():
        try:
            if row['owner_pid']:os.kill(row['owner_pid'],0);continue
        except ProcessLookupError:pass
        except PermissionError:continue
        r=b.get_report(c,row['report_id']);stamp=b.now();error='中文大纲生成被重启中断，原大纲与批改记录已保留，可点击重新生成。'
        c.execute("UPDATE navigation_jobs SET state='failed',error=?,updated=?,owner_pid=NULL WHERE report_id=?",(error,stamp,r['id']))
        r['navigation_job']={'run_id':row['run_id'],'state':'failed','updated':stamp,'error':error};r['revision']+=1;b.persist(c,r)
    resume_blocked(c)


def run_one(tls):
    import pilot_backend as b
    with b.db() as c:
        c.execute('BEGIN IMMEDIATE')
        row=c.execute("SELECT * FROM navigation_jobs WHERE state='queued' ORDER BY created LIMIT 1").fetchone()
        if not row:return False
        r=b.get_report(c,row['report_id']);stamp=b.now()
        if r.get('archived'):
            c.execute("UPDATE navigation_jobs SET state='cancelled',updated=? WHERE report_id=?",(stamp,r['id']));return True
        if not b.KEY:
            error='中文大纲等待分析服务连接。';c.execute("UPDATE navigation_jobs SET state='blocked',updated=?,error=? WHERE report_id=?",(stamp,error,r['id']))
            r['navigation_job']={'run_id':row['run_id'],'state':'blocked','updated':stamp,'error':error};b.persist(c,r);return True
        config=json.loads(c.execute('SELECT payload FROM settings WHERE id=1').fetchone()[0]);key=b.KEY
        token=row['run_id'];signature=row['source_signature']
        c.execute("UPDATE navigation_jobs SET state='running',updated=?,owner_pid=? WHERE report_id=?",(stamp,os.getpid(),r['id']))
        r['navigation_job']={'run_id':token,'state':'running','updated':stamp,'error':None};r['revision']+=1;b.persist(c,r)
    result=None;error=None
    try:
        if nav.source_signature(r)!=signature:raise ValueError('原文已变化，本次大纲任务未应用，请重新生成。')
        result=nav.generate(r,config,key,tls,b.DATA)
    except Exception as exc:error=str(exc) if isinstance(exc,ValueError) else '中文大纲未能生成，原大纲与批改记录已保留。'
    with b.db() as c:
        c.execute('BEGIN IMMEDIATE');job=c.execute('SELECT * FROM navigation_jobs WHERE report_id=?',(r['id'],)).fetchone()
        if not job or job['run_id']!=token or job['state']!='running':return True
        latest=b.get_report(c,r['id']);stamp=b.now()
        if latest.get('archived') or nav.source_signature(latest)!=signature:
            result=None;error='原文或归档状态已变化，本次结果未应用。';state='cancelled'
        elif result is None:state='failed'
        elif result.get('coverage',{}).get('state')!='complete':
            state='partial';error='部分中文概括、推论归属或表格指标未通过校验，可重新生成；已有大纲与批改记录已保留。'
            legacy=any(e.get('paragraph_summaries') for e in latest.get('teacher_maps',{}).get('outline',[]))
            if not latest.get('navigation_analysis') and not legacy:latest['navigation_analysis']=result
        else:
            # Only this generated namespace changes. Retain confirmed/confirmed_at,
            # findings, edits, scores, notes, annotations and concurrent teacher saves.
            b.snapshot(c,latest);latest['navigation_analysis']=result;state='done'
        latest['navigation_job']={'run_id':token,'state':state,'updated':stamp,'error':error};latest['revision']+=1;b.persist(c,latest)
        c.execute('UPDATE navigation_jobs SET state=?,updated=?,error=?,owner_pid=NULL WHERE report_id=?',(state,stamp,error,latest['id']))
    return True
