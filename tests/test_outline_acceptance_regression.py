"""Permanent acceptance regression: real shape, fictional content, no external calls."""
import base64
import collections
import copy
import unittest
from unittest.mock import patch
import auto_analysis
import navigation_analysis as nav
import navigation_canonical as canonical
import navigation_jobs as jobs
import pilot_backend as b
import test_navigation_pipeline as pipeline
import outline_regression_fixture as fixture

ALLOWED={'navigation_analysis','navigation_job','revision','updated'}

class OutlineAcceptanceRegressionTests(unittest.TestCase):
    setUp=pipeline.NavigationPipelineTests.setUp
    tearDown=pipeline.NavigationPipelineTests.tearDown
    call=pipeline.NavigationPipelineTests.call
    configure=pipeline.NavigationPipelineTests.configure

    def upload(self):
        self.configure()
        return self.call('reports',{'assignment_id':self.assignment_id,'filename':'fictional-regression.docx','file':base64.b64encode(fixture.document()).decode()})

    def generate(self):
        with patch.object(nav,'request_batch',side_effect=fixture.provider) as request,patch.object(nav,'request_table_context',side_effect=fixture.table_provider),patch('socket.socket.connect',side_effect=AssertionError('Regression must never use the network')):
            self.assertTrue(jobs.run_one(None))
        self.assertEqual(request.call_count,3,'Exactly three batches; no missing-target retry or manual completion')

    def ready(self):
        r=self.upload()
        findings=[{'id':str(n),'title':'Fictional finding','criterion_id':'methods','kind':'strength','paragraph_ids':['p3'],'quote':r['paragraphs'][2]['text'],'feedback':'Keep confirmed feedback','rationale':'Fictional rationale'} for n in range(1,10)]
        with patch.object(b,'analyze',return_value={'mode':'deepseek','summary':'Fictional overview','outline':[],'claims':[],'findings':findings}):self.assertTrue(auto_analysis.run_one(None))
        self.generate();return self.call('reports/'+r['id'])

    def assert_complete(self,r):
        layout=nav.plan(r,b.DATA);out=r['navigation_analysis'];records={s['paragraph_id']:s for s in out['paragraph_summaries']};byid={i['paragraph_id']:i for i in layout['items']}
        self.assertEqual(len(r['paragraphs']),fixture.EXPECTED['positions']);self.assertEqual(len(records),fixture.EXPECTED['summaries'])
        self.assertEqual([s['title'] for s in layout['sections']],['Introduction','Method','Result','Discussion','Reference list'])
        counts=collections.Counter(i['category'] for i in layout['items'])
        for kind in ['paragraph','reference','table_cell','caption','object']:self.assertEqual(counts[kind],fixture.EXPECTED[kind],kind)
        self.assertEqual(set(records),set(byid));self.assertEqual(out['coverage']['missing'],[])
        self.assertEqual(out['coverage']['state'],'complete');self.assertEqual(out['semantic_check']['validated'],23);self.assertEqual(out['table_context_check']['attempts'],1)
        self.assertNotIn('source_review',out,'No manual repair should be needed')
        for pid,s in records.items():
            i=byid[pid];self.assertEqual(s['source_text'],i['text']);self.assertEqual(s['section_id'],i['section_id']);self.assertIn(s['quote'],i['text'])
            if i['category'] in ('paragraph','reference'):
                self.assertTrue(canonical.evidence_valid(s['source_evidence'],pid,i['text'],s['quote']))
                self.assertNotIn('Wrong spelling',s['quote'])
            if i['category']=='paragraph':
                self.assertTrue(any(t in s['section_role'] for t in ['作者','原文','报告']))
                if 'research purpose' in i['text']:self.assertIn('研究目的',s['core_summary'])
                if 'prove' in i['text']:self.assertIn('原文相关措辞',s['section_role'])
            if i['category']=='reference':
                self.assertEqual(s['reference_citation_status'],'not_assessed');self.assertEqual(s['section_role'],canonical.REFERENCE_ROLE);self.assertIn('\u00a0',s['quote'])
        se=[s for pid,s in records.items() if byid[pid].get('quantity_kind')=='standard_error'];self.assertEqual(len(se),6)
        for s in se:self.assertIn('标准误',s['core_summary']);self.assertNotIn('context_interpretation',s)
        p_values=[s for pid,s in records.items() if byid[pid].get('quantity_kind')=='p_value'];self.assertEqual(len(p_values),1)
        self.assertIn('P值',p_values[0]['core_summary']);self.assertNotIn('context_interpretation',p_values[0])
        zero_se=[s for s in se if s['source_text']=='0'];self.assertEqual(len(zero_se),2)
        interpreted=[s for s in records.values() if s.get('context_interpretation')];self.assertEqual(len(interpreted),11)
        for s in interpreted:self.assertIn('基线',s['core_summary']);self.assertTrue(s['context_evidence'])

    def confirmed(self):
        r=self.ready();self.assert_complete(r)
        self.call('reports/'+r['id']+'/confirm',{'revision':r['revision'],'scores':{'methods':20,'results':20,'discussion':30},'reviews':{str(n):'accepted' if n<=7 else 'rejected' for n in range(1,10)},'suggestion_edits':{str(n):'Teacher-confirmed edit '+str(n) for n in range(1,10)},'feedback':'Protected feedback','notes':'Protected private note','annotations':[{'id':'a1','paragraph_id':'p3','quote':r['paragraphs'][2]['text'],'note':'Protected annotation'}]})
        return self.call('reports/'+r['id'])

    def test_upload_automatically_completes_the_106_anchor_case(self):
        r=self.ready();self.assert_complete(r);self.assertEqual(r['navigation_job']['state'],'done')

    def test_regeneration_preserves_all_teacher_fields_including_concurrent_confirmation(self):
        r=self.confirmed();self.call('reports/'+r['id']+'/regenerate-outline',{'revision':r['revision']});expected=[]
        def during(items,*args):
            if not expected:
                current=self.call('reports/'+r['id']);payload={k:copy.deepcopy(current.get(k)) for k in ['scores','reviews','suggestion_edits','annotations','notes','feedback']};payload.update(revision=current['revision'],feedback='Latest confirmed feedback')
                self.call('reports/'+r['id']+'/confirm',payload);expected.append(self.call('reports/'+r['id']))
            return fixture.provider(items,*args)
        with patch.object(nav,'request_batch',side_effect=during),patch.object(nav,'request_table_context',side_effect=fixture.table_provider),patch('socket.socket.connect',side_effect=AssertionError('No network')):jobs.run_one(None)
        final=self.call('reports/'+r['id']);self.assert_complete(final)
        for k in (set(expected[0])|set(final))-ALLOWED:self.assertEqual(final.get(k),expected[0].get(k),k)
        self.assertEqual(collections.Counter(final['reviews'].values()),{'accepted':7,'rejected':2})

    def test_unresolvable_evidence_keeps_the_previous_complete_outline_and_reviews(self):
        r=self.confirmed();prior=copy.deepcopy(r);self.call('reports/'+r['id']+'/regenerate-outline',{'revision':r['revision']})
        def invalid(items,*args):
            out=fixture.provider(items)
            for s in out['paragraph_summaries']:s['evidence_id']='other-paragraph:q2000:0'
            return out
        with patch.object(nav,'request_batch',side_effect=invalid),patch('socket.socket.connect',side_effect=AssertionError('No network')):jobs.run_one(None)
        final=self.call('reports/'+r['id']);self.assertEqual(final['navigation_job']['state'],'partial');self.assertEqual(final['navigation_analysis'],prior['navigation_analysis'])
        for k in (set(prior)|set(final))-ALLOWED:self.assertEqual(final.get(k),prior.get(k),k)

if __name__=='__main__':unittest.main()
