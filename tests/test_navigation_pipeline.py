"""Upload automation and navigation regeneration must never own grading fields."""
import base64
import copy
import io
import json
import threading
import unittest
import zipfile
from unittest.mock import patch
from xml.sax.saxutils import escape
import auto_analysis
import navigation_analysis as nav
import navigation_jobs as jobs
import pilot_backend as b
import test_user_workflow

PROTECTED=('scores','reviews','suggestion_edits','feedback','notes','teacher_summary','annotations','analysis','confirmed','confirmed_at','map_edits','teacher_maps','assignment')


def provider(items, *_args):
    return {'paragraph_summaries':[{'paragraph_id':i['paragraph_id'],'core_summary':'作者在本段交代研究背景或观察记录。','section_role':'交代作者在当前章节中的研究目的与材料。','quote':i['text'][-min(70,len(i['text'])):]} for i in items]}


class NavigationPipelineTests(unittest.TestCase):
    setUp=test_user_workflow.UserWorkflowTests.setUp
    tearDown=test_user_workflow.UserWorkflowTests.tearDown
    call=test_user_workflow.UserWorkflowTests.call
    configure=test_user_workflow.UserWorkflowTests.configure

    def upload(self):
        texts=['A fictional report about comparing two paper materials','Introduction','Background sentence. The research purpose is stated at the end of this complete paragraph.','Method','Observations were recorded in a notebook.','Result','The measurements are shown below.','Reference list','Author (2026). Fictional material comparison.']
        xml=''.join('<w:p><w:r><w:t>'+escape(t)+'</w:t></w:r></w:p>' for t in texts)
        output=io.BytesIO()
        with zipfile.ZipFile(output,'w') as z:z.writestr('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+xml+'</w:body></w:document>')
        return self.call('reports',{'assignment_id':self.assignment_id,'filename':'fictional-auto-outline.docx','file':base64.b64encode(output.getvalue()).decode()})

    def ready(self):
        self.configure();r=self.upload()
        with b.db() as c:
            r=b.get_report(c,r['id']);r['analysis']={'mode':'deepseek','summary':'Prior overview','outline':[],'claims':[], 'findings':[{'id':'1','title':'Prior finding','criterion_id':'methods','kind':'strength','paragraph_ids':['p3'],'quote':'Background sentence.','feedback':'Confirmed teacher feedback','rationale':'Prior rationale'}]};r['status']='ready'
            r.update(reviews={'1':'accepted'},suggestion_edits={'1':'Teacher-edited feedback'},scores={'methods':20,'results':20,'discussion':30},feedback='Private student feedback',notes='Private teacher note',teacher_summary='Teacher summary',annotations=[{'id':'a1','page':1,'paragraph_id':'p3','quote':'Background sentence.','note':'Teacher annotation'}],map_edits={'outline:p2':'Teacher intro title'},teacher_maps={})
            b.persist(c,r);c.execute("UPDATE analysis_jobs SET state='done' WHERE report_id=?",(r['id'],));c.execute("UPDATE navigation_jobs SET state='done' WHERE report_id=?",(r['id'],));r['navigation_job']['state']='done';b.persist(c,r)
        return r

    def enqueue(self,r):return self.call('reports/'+r['id']+'/regenerate-outline',{'revision':r['revision']})

    def test_upload_automatically_runs_review_then_chinese_navigation(self):
        self.configure();r=self.upload()
        self.assertEqual(r['navigation_job']['state'],'queued')
        with patch.object(b,'analyze',return_value={'mode':'deepseek','summary':'Overview','outline':[],'claims':[],'findings':[]}):
            self.assertTrue(auto_analysis.run_one(None))
        with patch.object(nav,'request_batch',side_effect=provider) as request:self.assertTrue(jobs.run_one(None))
        final=self.call('reports/'+r['id']);out=final['navigation_analysis']
        self.assertEqual(out['coverage']['state'],'complete');self.assertEqual(final['navigation_job']['state'],'done')
        target=next(i for i in request.call_args.args[0] if i['paragraph_id']=='p3')
        self.assertIn('purpose is stated at the end',target['text'])
        self.assertEqual(len(out['paragraph_summaries']),4)
        self.assertEqual(final['analysis']['summary'],'Overview')
        self.assertEqual(out['paragraph_summaries'][0]['section_id'],'p2')

    def test_regeneration_keeps_confirmed_feedback_scores_annotations_and_confirmation(self):
        r=self.ready();r=self.call('reports/'+r['id']+'/confirm',{'revision':r['revision'],'scores':r['scores'],'reviews':r['reviews'],'suggestion_edits':r['suggestion_edits'],'feedback':r['feedback'],'notes':r['notes'],'annotations':r['annotations'],'teacher_summary':r['teacher_summary']})
        expected={k:copy.deepcopy(r.get(k)) for k in PROTECTED};self.enqueue(r)
        with patch.object(nav,'request_batch',side_effect=provider):jobs.run_one(None)
        final=self.call('reports/'+r['id'])
        for k,v in expected.items():self.assertEqual(final.get(k),v,k)
        self.assertTrue(final['confirmed']);self.assertEqual(final['navigation_job']['state'],'done')

    def test_concurrent_teacher_save_and_confirmation_survive_generation(self):
        r=self.ready();self.enqueue(r);started=threading.Event();release=threading.Event();errors=[]
        def slow(items,*args):started.set();self.assertTrue(release.wait(5));return provider(items,*args)
        def worker():
            try:jobs.run_one(None)
            except Exception as exc:errors.append(exc)
        with patch.object(nav,'request_batch',side_effect=slow):
            thread=threading.Thread(target=worker);thread.start()
            try:
                self.assertTrue(started.wait(3));current=self.call('reports/'+r['id'])
                self.assertEqual(current['status'],'ready')
                saved=self.call('reports/'+r['id']+'/confirm',{'revision':current['revision'],'scores':{'methods':23,'results':22,'discussion':31},'reviews':{'1':'accepted'},'suggestion_edits':current['suggestion_edits'],'feedback':'Concurrent final feedback','notes':'Concurrent note','annotations':current['annotations']})
            finally:release.set();thread.join(5)
        self.assertFalse(errors);self.assertFalse(thread.is_alive());final=self.call('reports/'+r['id'])
        for k in PROTECTED:self.assertEqual(final.get(k),saved.get(k),k)
        self.assertEqual(final['scores']['methods'],23);self.assertTrue(final['confirmed'])

    def test_failure_and_partial_response_keep_previous_complete_outline(self):
        r=self.ready();self.enqueue(r)
        with patch.object(nav,'request_batch',side_effect=provider):jobs.run_one(None)
        r=self.call('reports/'+r['id']);prior=copy.deepcopy(r['navigation_analysis']);expected={k:copy.deepcopy(r.get(k)) for k in PROTECTED}
        for response in [ValueError('offline'),{'paragraph_summaries':[]}]:
            r=self.call('reports/'+r['id']);self.enqueue(r)
            with patch.object(nav,'request_batch',side_effect=response if isinstance(response,Exception) else None,return_value=response if isinstance(response,dict) else None):jobs.run_one(None)
            final=self.call('reports/'+r['id']);self.assertEqual(final['navigation_analysis'],prior);self.assertIn(final['navigation_job']['state'],('failed','partial'))
            for k,v in expected.items():self.assertEqual(final.get(k),v,k)

    def test_retry_targets_only_invalid_or_missing_paragraphs(self):
        r=self.ready();layout=nav.plan(r,b.DATA);targets=[i for i in layout['items'] if i['category'] in ('paragraph','reference')];first=provider(targets);first['paragraph_summaries'][0]['evidence_id']='unknown-source-option'
        with patch.object(nav,'request_batch',side_effect=[first,provider([targets[0]])]) as request:out=nav.generate(r,{'model':'fictional-model'},'fictional-key',None,b.DATA)
        self.assertEqual(out['coverage']['state'],'complete');self.assertEqual(len(request.call_args_list[1].args[0]),1)
        self.assertEqual(request.call_args_list[1].args[0][0]['paragraph_id'],targets[0]['paragraph_id'])

    def test_duplicate_requests_and_stale_revision_never_duplicate_calls(self):
        r=self.ready();queued=self.enqueue(r);self.assertEqual(self.enqueue(queued)['navigation_job']['run_id'],queued['navigation_job']['run_id'])
        with self.assertRaisesRegex(ValueError,'更新|变化'):self.enqueue(r)
        with patch.object(nav,'request_batch',side_effect=provider) as request:jobs.run_one(None);self.assertFalse(jobs.run_one(None))
        self.assertEqual(request.call_count,1)

    def test_legacy_analyze_of_reviewed_report_is_navigation_only(self):
        r=self.ready();expected={k:copy.deepcopy(r.get(k)) for k in PROTECTED}
        with patch.object(b,'analyze',side_effect=AssertionError('Must not rerun grading')):
            queued=self.call('reports/'+r['id']+'/analyze',{'revision':r['revision'],'mode':'deepseek'})
        self.assertEqual(queued['navigation_job']['state'],'queued')
        for k,v in expected.items():self.assertEqual(queued.get(k),v,k)

    def test_changed_source_prevents_applying_inflight_result(self):
        r=self.ready();self.enqueue(r)
        def change_source(items,*args):
            with b.db() as c:
                latest=b.get_report(c,r['id']);latest['paragraphs'][2]['text']+=' changed';b.persist(c,latest)
            return provider(items,*args)
        with patch.object(nav,'request_batch',side_effect=change_source):jobs.run_one(None)
        final=self.call('reports/'+r['id']);self.assertNotIn('navigation_analysis',final);self.assertEqual(final['navigation_job']['state'],'cancelled')

    def test_blocked_service_resumes_and_interrupted_call_requires_explicit_retry(self):
        r=self.upload();self.assertEqual(r['navigation_job']['state'],'blocked');self.configure()
        self.assertEqual(self.call('reports/'+r['id'])['navigation_job']['state'],'queued')
        with b.db() as c:
            c.execute("UPDATE navigation_jobs SET state='running',owner_pid=NULL WHERE report_id=?",(r['id'],));jobs.recover(c)
        r=self.call('reports/'+r['id']);self.assertEqual(r['navigation_job']['state'],'failed')
        self.assertFalse(jobs.run_one(None))

    def test_quote_language_and_duplicate_validation_ignore_injected_scores(self):
        r=self.ready();item=nav.plan(r,b.DATA)['items'][0];good=provider([item]);good['scores']={'methods':0}
        self.assertEqual(len(nav.validate_batch(good,[item])),1)
        duplicate=copy.deepcopy(good);duplicate['paragraph_summaries']*=2;self.assertFalse(nav.validate_batch(duplicate,[item]))
        for field,value in [('section_role',''),('core_summary','English only'),('quote','invented')]:
            bad=copy.deepcopy(good);bad['paragraph_summaries'][0][field]=value;self.assertFalse(nav.validate_batch(bad,[item]))

    def test_real_word_table_membership_prevents_cell_headings_from_becoming_sections(self):
        self.configure();buf=io.BytesIO()
        xml='<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Result</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Method</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>23</w:t></w:r></w:p></w:tc></w:tr></w:tbl><w:p><w:r><w:t>The result is described here.</w:t></w:r></w:p></w:body></w:document>'
        with zipfile.ZipFile(buf,'w') as z:z.writestr('word/document.xml',xml)
        r=self.call('reports',{'assignment_id':self.assignment_id,'filename':'fictional-table.docx','file':base64.b64encode(buf.getvalue()).decode()})
        layout=nav.plan(r,b.DATA)
        self.assertEqual(len(layout['sections']),1);self.assertEqual(layout['tableByParagraph'],{'p2':'t1','p3':'t1'})
        self.assertEqual(layout['tables'][0]['rows'],[['Method','23']]);self.assertEqual(next(i for i in layout['items'] if i['paragraph_id']=='p3')['row_label'],'Method')
        with patch.object(nav,'request_batch',side_effect=provider) as request, patch.object(nav,'request_table_context',return_value={'table_interpretations':[]}):out=nav.generate(r,{'model':'fictional'},'fictional',None,b.DATA)
        self.assertEqual(len(request.call_args.args[0]),1);self.assertEqual(out['coverage']['state'],'complete')

    def test_model_request_contains_source_context_but_no_teacher_data(self):
        r=self.ready();items=[i for i in nav.plan(r,b.DATA)['items'] if i['category']=='paragraph']
        response=io.BytesIO(json.dumps({'choices':[{'finish_reason':'stop','message':{'content':json.dumps(provider(items))}}]}).encode())
        with patch.object(nav,'urlopen',return_value=response) as request:nav.request_batch(items,{'model':'fictional-model'},'fictional-key',None)
        payload=json.loads(request.call_args.args[0].data);sent=json.dumps(payload)
        for key in ['notes','feedback','teacher_summary']:
            self.assertNotIn(r[key],sent)
        self.assertNotIn('Confirmed teacher feedback',sent);self.assertNotIn('suggestion_edits',sent)
        self.assertEqual(json.loads(payload['messages'][1]['content'])['targets'][0]['text'],items[0]['text'])


if __name__=='__main__':unittest.main()
