"""Whitespace recovery and source-evidenced table meanings; no fixed control value."""
import copy
import io
import json
import unittest
from unittest.mock import patch
import navigation_context as context
import navigation_analysis as nav
import navigation_jobs as jobs
import pilot_backend as b
import test_navigation_pipeline as pipeline
PROTECTED=pipeline.PROTECTED
provider=pipeline.provider


class QuoteAlignmentTests(unittest.TestCase):
    def test_only_whitespace_is_recovered_to_the_actual_source(self):
        for gap in ['\u00a0','\u202f','\t','\r\n','  ']:
            source='Author,'+gap+'A. (2025). A fictional reference.'
            out=context.align_quote('Author, A. (2025).',source)
            self.assertEqual(out['quote'],'Author,'+gap+'A. (2025).')
            self.assertEqual(out['method'],'whitespace_only')
            self.assertIn(out['quote'],source)
        self.assertEqual(context.align_quote('Exact quote','Exact quote')['method'],'exact')

    def test_non_whitespace_changes_and_ambiguous_matches_are_rejected(self):
        for quote in ['Author A (2025)','author, A. (2025)','Author, A. (2026)','Author,A. (2025)','Author, A.(2025)','Author, A. (2025). extra']:
            self.assertIsNone(context.align_quote(quote,'Author,\u00a0A. (2025).'))
        self.assertIsNone(context.align_quote('A B','A\u00a0B; A\tB'))
        self.assertIsNone(context.align_quote('A B','A\u200bB'))
        self.assertIsNone(context.align_quote('A B','A'+' '*2001+'B'))
        for quote in ['', ' \t', None, [], 6]:self.assertIsNone(context.align_quote(quote,'source'))

    def test_reference_quote_is_accepted_on_first_pass_with_original_characters(self):
        item={'paragraph_id':'r1','text':'Author,\u00a0A. (2025). Fictional material.','section':'References','section_id':'h','category':'reference','visual_only':False,'previous':'','next':''}
        layout={'items':[item],'sections':[],'tables':[],'tableByParagraph':{}}
        response=provider([item]);response['paragraph_summaries'][0]['quote']=item['text'].replace('\u00a0',' ')
        with patch.object(nav,'plan',return_value=layout),patch.object(nav,'request_batch',return_value=response) as request:
            out=nav.generate({'paragraphs':[]},{'model':'fictional'},'fictional',None,None)
        self.assertEqual(request.call_count,1)
        self.assertEqual(out['coverage']['state'],'complete')
        self.assertEqual(out['paragraph_summaries'][0]['quote'],item['text'])
        self.assertEqual(out['paragraph_summaries'][0]['source_evidence']['version'],'source-evidence-v1')
        self.assertEqual(out['paragraph_summaries'][0]['reference_citation_status'],'not_assessed')


def table_layout(value='8', explanation=True):
    text=f'The blank-control reading of {value} represents the holder width rather than an observed wet area. The sample reading of 0 is a measured zero.'
    items=[{'paragraph_id':'a','text':value,'category':'table_cell','visual_only':False,'section_id':'h','section':'Results','table_id':'t1','row':2,'column':2,'row_label':'Blank control'},
           {'paragraph_id':'b','text':'0','category':'table_cell','visual_only':False,'section_id':'h','section':'Results','table_id':'t1','row':3,'column':2,'row_label':'Sample'},
           {'paragraph_id':'c','text':value,'category':'table_cell','visual_only':False,'section_id':'h','section':'Results','table_id':'t2','row':2,'column':2,'row_label':'Another sample'}]
    if explanation:items.append({'paragraph_id':'note','text':text,'category':'paragraph','visual_only':False,'section_id':'h','section':'Discussion','previous':'','next':''})
    return {'items':items,'sections':[],'tables':[{'table_id':'t1','rows':[['Group','Area'],['Blank control',value],['Sample','0']]}],'tableByParagraph':{'a':'t1','b':'t1','c':'t2'}}


def interpretation(layout):
    group=next(g for g in context.groups_for(layout) if g['table_id']=='t1' and g['recorded_value']==layout['items'][0]['text'])
    return {'table_interpretations':[{'group_id':group['group_id'],'paragraph_ids':['a'],'meaning':'原文说明此对照记录为托架宽度，并非实际观测的润湿范围。','section_role':'澄清记录基线的含义，为比较观测结果提供前提。','evidence':[{'paragraph_id':'note','quote':layout['items'][-1]['text'].split(' The sample')[0]}]}]}


class TableContextTests(unittest.TestCase):
    def generate(self,layout,response):
        with patch.object(nav,'plan',return_value=layout),patch.object(nav,'request_batch',side_effect=provider),patch.object(nav,'request_table_context',return_value=response) as request:
            return nav.generate({'paragraphs':[]},{'model':'fictional'},'fictional',None,None),request.call_count

    def test_arbitrary_records_use_explicit_context_without_cross_table_or_zero_assumptions(self):
        for value in ['8','0','6','12.5','ND']:
            layout=table_layout(value);out,calls=self.generate(layout,interpretation(layout));records={r['paragraph_id']:r for r in out['paragraph_summaries']}
            self.assertEqual(calls,1);self.assertEqual(out['coverage']['state'],'complete')
            self.assertIn('托架宽度',records['a']['core_summary']);self.assertEqual(records['a']['quote'],value)
            self.assertNotIn('原文解释',records['b']['core_summary']);self.assertNotIn('原文解释',records['c']['core_summary'])
            self.assertIn(records['a']['context_evidence'][0]['quote'],layout['items'][-1]['text'])

    def test_absent_or_unclear_context_keeps_literal_records(self):
        for explanation in [False,True]:
            out,calls=self.generate(table_layout(explanation=explanation),{'table_interpretations':[]})
            self.assertEqual(calls,int(explanation));self.assertEqual(out['coverage']['state'],'complete')
            self.assertFalse(any('context_evidence' in r for r in out['paragraph_summaries']))
            self.assertTrue(all('纸片' not in r['core_summary'] for r in out['paragraph_summaries']))

    def test_invalid_context_quotes_scopes_duplicates_and_schema_are_incomplete(self):
        layout=table_layout();groups=context.groups_for(layout);source=context.context_for(layout)
        mutations=[lambda e:e.update(group_id=[]),lambda e:e.update(paragraph_ids=['c']),lambda e:e['evidence'][0].update(quote='Invented explanation'),lambda e:e['evidence'][0].update(paragraph_id=['note']),lambda e:e['evidence'][0].update(paragraph_id='private-note'),lambda e:e.update(meaning='English only')]
        for mutate in mutations:
            response=interpretation(layout);mutate(response['table_interpretations'][0]);accepted,errors=context.validate_interpretations(response,groups,source)
            self.assertFalse(accepted);self.assertTrue(errors)
            out,_=self.generate(layout,response);self.assertEqual(out['coverage']['state'],'partial')
        response=interpretation(layout);response['table_interpretations']*=3
        accepted,errors=context.validate_interpretations(response,groups,source)
        self.assertFalse(accepted);self.assertIn('duplicate_context_target',errors)

    def test_table_request_sends_source_only_with_row_column_context(self):
        layout=table_layout();groups=context.groups_for(layout)
        with patch.object(nav,'_request_json',return_value={'table_interpretations':[]}) as request:nav.request_table_context(layout,groups,{'model':'fictional'},'key',None)
        payload=request.call_args.args[1]
        self.assertEqual(payload['groups'][0]['cells'][0]['row_label'],'Blank control')
        self.assertEqual(payload['tables'][0]['rows'][1],['Blank control','8'])
        self.assertEqual(payload['report_context'][0]['text'],layout['items'][-1]['text'])
        for field in ['scores','reviews','notes','feedback','annotations','suggestion_edits']:self.assertNotIn(field,payload)

    def test_explanatory_table_note_is_also_locatable_context(self):
        layout=table_layout(explanation=False)
        note={'paragraph_id':'note','text':'For the blank control, 8 represents holder width only.','category':'table_cell','visual_only':False,'section':'Results','section_id':'h','table_id':'t1','row':4,'column':1}
        layout['items'].append(note)
        response=interpretation(layout);response['table_interpretations'][0]['evidence']=[{'paragraph_id':'note','quote':note['text']}]
        out,calls=self.generate(layout,response)
        self.assertEqual(calls,1);self.assertEqual(out['coverage']['state'],'complete')
        self.assertEqual(context.context_for(layout)[0]['row'],4)
        self.assertEqual(out['paragraph_summaries'][0]['context_evidence'][0]['paragraph_id'],'note')


class ContextPreservationTests(unittest.TestCase):
    setUp=pipeline.NavigationPipelineTests.setUp
    tearDown=pipeline.NavigationPipelineTests.tearDown
    call=pipeline.NavigationPipelineTests.call
    configure=pipeline.NavigationPipelineTests.configure
    upload=pipeline.NavigationPipelineTests.upload
    ready=pipeline.NavigationPipelineTests.ready
    enqueue=pipeline.NavigationPipelineTests.enqueue

    def test_context_success_concurrent_confirmation_and_failure_preserve_teacher_fields(self):
        r=self.ready();layout=table_layout();self.enqueue(r)
        def context_during_confirmation(*args):
            current=self.call('reports/'+r['id'])
            saved=self.call('reports/'+r['id']+'/confirm',{'revision':current['revision'],'scores':current['scores'],'reviews':current['reviews'],'suggestion_edits':current['suggestion_edits'],'feedback':'Concurrent confirmed feedback','notes':current['notes'],'annotations':current['annotations'],'teacher_summary':current['teacher_summary']})
            self.expected={k:copy.deepcopy(saved.get(k)) for k in PROTECTED}
            return interpretation(layout)
        with patch.object(nav,'plan',return_value=layout),patch.object(nav,'request_batch',side_effect=provider),patch.object(nav,'request_table_context',side_effect=context_during_confirmation):jobs.run_one(None)
        final=self.call('reports/'+r['id']);self.assertEqual(final['navigation_job']['state'],'done')
        for k,v in self.expected.items():self.assertEqual(final.get(k),v,k)
        prior=copy.deepcopy(final['navigation_analysis'])
        for response in [ValueError('context offline'),{'table_interpretations':[{'group_id':'unknown'}]}]:
            current=self.call('reports/'+r['id']);self.enqueue(current)
            with patch.object(nav,'plan',return_value=layout),patch.object(nav,'request_batch',side_effect=provider),patch.object(nav,'request_table_context',side_effect=response if isinstance(response,Exception) else None,return_value=response if isinstance(response,dict) else None):jobs.run_one(None)
            final=self.call('reports/'+r['id']);self.assertEqual(final['navigation_analysis'],prior)
            self.assertIn(final['navigation_job']['state'],('partial','failed'))
            for k,v in self.expected.items():self.assertEqual(final.get(k),v,k)


if __name__=='__main__':unittest.main()
