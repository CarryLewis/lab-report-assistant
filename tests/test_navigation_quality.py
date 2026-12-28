"""Adversarial source attribution, quantity types, and navigation-only failure guards."""
import copy
import unittest
from unittest.mock import patch
import navigation_quality as quality
import navigation_analysis as nav
import navigation_context as context
import navigation_jobs as jobs
import test_navigation_pipeline as pipeline


def paragraph(text='The author suggests that the lower SE indicates greater stability.'):
    return {'paragraph_id':'p','category':'paragraph','text':text,'section_id':'h','section':'Discussion','previous':'','next':'','visual_only':False}


def draft(core='作者以较小的SE推断样本表现更稳定。',role='呈现作者对SE与稳定性的推论，承接描述性统计。'):
    return {'core_summary':core,'section_role':role}


class AttributionTests(unittest.TestCase):
    def test_both_fields_and_each_separate_claim_keep_source_ownership(self):
        item=paragraph();self.assertFalse(quality.summary_errors(draft(),item))
        for core,role in [('SE较小证明其生长更稳定。','解释作者对稳定性的推论。'),('作者比较了均值。SE显示生长更稳定。','解释作者的稳定性推论。'),('作者以SE推断稳定性。','解释两组稳定性差异。')]:
            self.assertTrue(quality.summary_errors(draft(core,role),item))
        self.assertFalse(quality.summary_errors(draft('作者以较小SE推断稳定性。','解释作者的稳定性推论；不据此认定生物学稳定性。'),item))

    def test_proof_rhetoric_is_neither_silently_softened_nor_invented(self):
        item=paragraph('This result proves the correctness of the hypothesis.')
        self.assertIn('source_proof_rhetoric_missing',quality.summary_errors(draft('作者认为结果支持假设。','作者用结果回应假设。'),item))
        self.assertFalse(quality.summary_errors(draft('作者声称结果“证明”了假设。','将作者的“证明”主张与研究假设联系起来。'),item))
        negative=paragraph('This observation cannot prove the hypothesis.')
        self.assertFalse(quality.asserted_proof(negative['text']))
        for text in ['There is no proof of this claim.','The observation fails to prove it.','There is insufficient evidence to prove it.']:self.assertFalse(quality.asserted_proof(text),text)
        self.assertTrue(quality.asserted_proof('This not only proves the claim but explains it.'))
        self.assertIn('unsupported_proof_claim',quality.summary_errors(draft('作者认为结果证明假设。','呈现作者对假设的论述。'),negative))
        self.assertFalse(quality.summary_errors(draft('作者说明该观察不能证明假设。','限定作者对观察结果的解释范围。'),negative))
        self.assertIn('source_proof_rhetoric_missing',quality.summary_errors(draft('作者说明结果不能证明假设。','限定作者的结论。'),item))

    def test_reference_title_does_not_inherit_article_type_from_journal(self):
        ref={**paragraph('Example (2026). A fictional paper. Nature Reviews Example.'),'category':'reference'}
        self.assertIn('unsupported_reference_type',quality.summary_errors(draft('该条目是一篇综述。','提供参考资料的出处。'),ref))
        self.assertIn('unverified_in_text_citation',quality.summary_errors(draft('条目主题为虚构材料。','提供讨论中引用的文献来源。'),ref))
        self.assertFalse(quality.summary_errors(draft('条目主题为虚构材料。','列出资料出处，不据此推断正文是否引用。'),ref))
        ref['text']='Example (2026). A Review of Fictional Materials. Example Journal.'
        self.assertFalse(quality.summary_errors(draft('虚构材料综述条目。','列出相关资料出处。'),ref))

    def test_long_repetition_is_rejected_and_only_invalid_targets_are_retried(self):
        item=paragraph('The author reports fictional observations.')
        good={**draft('作者介绍虚构观测。','交代作者报告的观测。'),'paragraph_id':'p','quote':item['text']}
        long={**good,'core_summary':'作者报告'+('虚构材料的观测。'*25)}
        self.assertFalse(nav.validate_batch({'paragraph_summaries':[long]},[item]))
        bad={**good,'core_summary':'作者证明生物学稳定性。'}
        layout={'items':[item],'sections':[],'tables':[],'tableByParagraph':{}}
        with patch.object(nav,'plan',return_value=layout),patch.object(nav,'request_batch',side_effect=[{'paragraph_summaries':[bad]},{'paragraph_summaries':[good]}]) as request:
            out=nav.generate({'paragraphs':[]},{'model':'fictional'},'fictional',None,None)
        self.assertEqual(request.call_count,2);self.assertEqual(out['coverage']['state'],'complete')
        self.assertEqual(out['paragraph_summaries'][0]['semantic_validation']['state'],'passed')


def table(rows):
    items=[]
    for r,row in enumerate(rows,1):
        for c,text in enumerate(row,1):
            if not text:continue
            items.append({'paragraph_id':f'r{r}c{c}','category':'table_cell','table_id':'t1','row':r,'column':c,'row_label':row[0],'text':text,'section_id':'h','section':'Results','visual_only':False})
    return {'items':items,'tables':[{'table_id':'t1','rows':rows}],'sections':[],'tableByParagraph':{i['paragraph_id']:'t1' for i in items}}


class QuantityTests(unittest.TestCase):
    def test_se_in_rows_and_columns_remains_a_statistic_for_any_recorded_value(self):
        for value in ['0','6','8','12.5']:
            for rows,pid in [([['Quantity','Control'],['Reading',value],['SE',value]],'r3c2'),([['Group','Reading','SE'],['Control',value,value]],'r2c3')]:
                layout=quality.enrich_tables(table(rows));item=next(i for i in layout['items'] if i['paragraph_id']==pid)
                self.assertEqual(item['quantity_kind'],'standard_error');core,role=quality.table_draft(item)
                self.assertIn('标准误',core);self.assertIn(value,core);self.assertIn('不是原始观测',role)
                self.assertTrue(item['quantity_evidence']);self.assertFalse(any(pid in [c['paragraph_id'] for c in g['cells']] for g in context.groups_for(layout)))

    def test_sd_p_values_variance_and_sample_size_are_not_measurements(self):
        for label,kind in [('SEM (mm)','standard_error'),('标准误差','standard_error'),('SD','standard_deviation'),('方差','variance'),('P-value','p_value'),('N','sample_size'),('95% CI','confidence_interval'),('Mean ± SE','mean_with_se')]:
            layout=quality.enrich_tables(table([['Quantity','Sample'],[label,'0']]))
            item=layout['items'][-1];self.assertEqual(item['quantity_kind'],kind,label)
            self.assertFalse(context.groups_for(layout),label)

    def test_equal_mean_reading_and_se_values_cannot_share_a_context_group(self):
        layout=quality.enrich_tables(table([['Quantity','Control'],['Reading','8'],['Mean','8'],['SE','8']]))
        groups=context.groups_for(layout);self.assertEqual(len(groups),2)
        self.assertEqual({g['quantity_kind'] for g in groups},{'measurement','mean'})
        output={'table_interpretations':[{'group_id':groups[0]['group_id'],'paragraph_ids':['r4c2'],'meaning':'原文解释为托架基线。','section_role':'澄清记录基线。','evidence':[{'paragraph_id':'note','quote':'The reading is a holder baseline.'}]}]}
        self.assertEqual(context.validate_interpretations(output,groups,[{'paragraph_id':'note','text':'The reading is a holder baseline.'}])[1],['invalid_context_scope'])

    def test_mean_role_survives_context_and_se_never_reaches_the_interpretation_provider(self):
        layout=table([['Quantity','Control'],['Reading','8'],['Mean','8'],['SE','0']]);layout['items'].append(paragraph('The control reading is a holder baseline; its average is the average of that recorded baseline.'))
        layout['items'][-1]['paragraph_id']='note'
        def explain(layout,groups,*args):
            self.assertNotIn('r4c2',{c['paragraph_id'] for g in groups for c in g['cells']})
            group=next(g for g in groups if g['quantity_kind']=='mean')
            return {'table_interpretations':[{'group_id':group['group_id'],'paragraph_ids':['r3c2'],'meaning':'原文说明为基线记录的平均值。','section_role':'联系原文对基线均值的说明。','evidence':[{'paragraph_id':'note','quote':layout['items'][-1]['text']}]}]}
        with patch.object(nav,'plan',return_value=layout),patch.object(nav,'request_batch',side_effect=pipeline.provider),patch.object(nav,'request_table_context',side_effect=explain):out=nav.generate({'paragraphs':[]},{'model':'fictional'},'fictional',None,None)
        records={s['paragraph_id']:s for s in out['paragraph_summaries']}
        self.assertEqual(out['coverage']['state'],'complete');self.assertIn('均值',records['r3c2']['section_role'])
        self.assertIn('标准误',records['r4c2']['core_summary']);self.assertNotIn('context_interpretation',records['r4c2'])

    def test_conflicting_explicit_headers_remain_uncertain(self):
        layout=quality.enrich_tables(table([['Group','SE'],['Mean','8']]))
        self.assertEqual(layout['items'][-1]['quantity_kind'],'ambiguous');self.assertFalse(context.groups_for(layout))
        self.assertIn('待核对',quality.table_draft(layout['items'][-1])[0])
        with patch.object(nav,'plan',return_value=layout):out=nav.generate({'paragraphs':[]},{'model':'fictional'},'fictional',None,None)
        self.assertEqual(out['semantic_check']['state'],'partial');self.assertEqual(out['coverage']['state'],'partial')

    def test_context_inferences_require_ownership_and_cannot_relabel_a_quantity(self):
        self.assertIn('unattributed_context_inference',quality.context_errors('SE较小表明更稳定。','说明作者的比较。','The author suggests stability.'))
        self.assertIn('context_relabels_statistic',quality.context_errors('原文说明该值是标准误。','联系原文记录。','The mean was reported.'))
        self.assertIn('unsupported_context_proof',quality.context_errors('作者认为这证明假设。','回应作者假设。','The result cannot prove the hypothesis.'))
        self.assertFalse(quality.context_errors('原文将该记录解释为基线，而不是标准误。','澄清原文数据的含义。','This is a baseline reading.'))

    def test_semantic_failure_in_context_preserves_source_records_and_marks_partial(self):
        layout=table([['Group','Reading'],['Control','8']]);note=paragraph('The recorded value represents the holder width.');note['paragraph_id']='note';layout['items'].append(note)
        group=context.groups_for(layout)[0]
        response={'table_interpretations':[{'group_id':group['group_id'],'paragraph_ids':['r2c2'],'meaning':'这证明材料更稳定。','section_role':'回应作者的假设。','evidence':[{'paragraph_id':'note','quote':note['text']}]}]}
        with patch.object(nav,'plan',return_value=layout),patch.object(nav,'request_batch',side_effect=pipeline.provider),patch.object(nav,'request_table_context',return_value=response):out=nav.generate({'paragraphs':[]},{'model':'fictional'},'fictional',None,None)
        self.assertEqual(out['coverage']['state'],'partial');self.assertIn('unsupported_context_proof',out['table_context_check']['errors'])
        self.assertNotIn('context_interpretation',next(r for r in out['paragraph_summaries'] if r['paragraph_id']=='r2c2'))

    def test_context_retry_is_bounded_and_does_not_repeat_valid_groups(self):
        layout=table([['Group','Reading'],['Blank','8'],['Other blank','10']]);note=paragraph('Both blank readings represent their respective holder widths.');note['paragraph_id']='note';layout['items'].append(note)
        groups=context.groups_for(layout)
        def entry(group,quote):return {'group_id':group['group_id'],'paragraph_ids':[group['cells'][0]['paragraph_id']],'meaning':'原文说明该记录为对应托架宽度。','section_role':'联系原文对基线记录的说明。','evidence':[{'paragraph_id':'note','quote':quote}]}
        first={'table_interpretations':[entry(groups[0],note['text']),entry(groups[1],'Invented source quote')]}
        second={'table_interpretations':[entry(groups[1],note['text'])]}
        with patch.object(nav,'plan',return_value=layout),patch.object(nav,'request_batch',side_effect=pipeline.provider),patch.object(nav,'request_table_context',side_effect=[first,second]) as request:
            out=nav.generate({'paragraphs':[]},{'model':'fictional'},'fictional',None,None)
        self.assertEqual(out['coverage']['state'],'complete');self.assertEqual(out['table_context_check']['attempts'],2)
        self.assertEqual(len(request.call_args_list[1].args[1]),1)
        self.assertEqual(request.call_args_list[1].args[1][0]['group_id'],groups[1]['group_id'])
        self.assertEqual(out['table_context_check']['interpreted'],2)

    def test_numeric_support_requires_an_explanation_and_cannot_cross_group(self):
        layout=table([['Group','Reading'],['Blank','8'],['Sample','12']]);groups=context.groups_for(layout)
        prose=[{'paragraph_id':'note','text':'The blank value represents holder width.'}]
        e={'group_id':groups[0]['group_id'],'paragraph_ids':['r2c2'],'meaning':'原文说明该值是托架宽度。','section_role':'联系原文对基线的说明。','evidence':[{'paragraph_id':'r2c2','quote':'8'}]}
        self.assertIn('missing_explanatory_context',context.validate_interpretations({'table_interpretations':[e]},groups,prose)[1])
        e['evidence'].append({'paragraph_id':'note','quote':prose[0]['text']})
        accepted,errors=context.validate_interpretations({'table_interpretations':[e]},groups,prose)
        self.assertFalse(errors);self.assertEqual(accepted['r2c2']['context_evidence'][0]['evidence_role'],'record_value')
        e['evidence'][0]={'paragraph_id':'r3c2','quote':'12'}
        self.assertIn('unlocated_context_evidence',context.validate_interpretations({'table_interpretations':[e]},groups,prose)[1])


class SemanticPreservationTests(unittest.TestCase):
    setUp=pipeline.NavigationPipelineTests.setUp
    tearDown=pipeline.NavigationPipelineTests.tearDown
    call=pipeline.NavigationPipelineTests.call
    configure=pipeline.NavigationPipelineTests.configure
    upload=pipeline.NavigationPipelineTests.upload
    ready=pipeline.NavigationPipelineTests.ready
    enqueue=pipeline.NavigationPipelineTests.enqueue

    def test_exhausted_semantic_validation_keeps_prior_outline_and_latest_confirmation(self):
        r=self.ready();self.enqueue(r)
        with patch.object(nav,'request_batch',side_effect=pipeline.provider):jobs.run_one(None)
        r=self.call('reports/'+r['id']);prior=copy.deepcopy(r['navigation_analysis']);self.enqueue(r)
        def invalid(items,*args):
            current=self.call('reports/'+r['id'])
            saved=self.call('reports/'+r['id']+'/confirm',{'revision':current['revision'],'scores':current['scores'],'reviews':current['reviews'],'suggestion_edits':current['suggestion_edits'],'feedback':'Latest teacher-confirmed feedback','notes':current['notes'],'annotations':current['annotations']})
            self.expected={k:copy.deepcopy(saved.get(k)) for k in pipeline.PROTECTED}
            out=pipeline.provider(items)
            for value in out['paragraph_summaries']:value['core_summary']='SE证明生物学稳定性。'
            return out
        with patch.object(nav,'request_batch',side_effect=invalid):jobs.run_one(None)
        final=self.call('reports/'+r['id']);self.assertEqual(final['navigation_job']['state'],'partial');self.assertEqual(final['navigation_analysis'],prior)
        for key,value in self.expected.items():self.assertEqual(final.get(key),value,key)


if __name__=='__main__':unittest.main()
