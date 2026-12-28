"""Actual failure families are resolved from source ownership, not looser matching."""
import copy
import unittest
from unittest.mock import patch
import navigation_analysis as nav
import navigation_canonical as canonical
import navigation_context as context
import navigation_quality as quality
import navigation_jobs as jobs
import test_navigation_pipeline as pipeline


def item(text='The author suggests greater stability.',category='paragraph',pid='p3'):
    return {'paragraph_id':pid,'text':text,'category':category,'section_id':'p2','section':'Discussion','previous':'','next':'','visual_only':False}


def raw(core='较小的SE意味着更稳定。',role='解释两组稳定性差异。',**extra):
    return {'paragraph_id':'p3','core_summary':core,'section_role':role,**extra}


def generate(i,response):
    layout={'sections':[],'tables':[],'items':[i],'tableByParagraph':{}}
    with patch.object(nav,'plan',return_value=layout),patch.object(nav,'request_batch',return_value={'paragraph_summaries':[response]}) as request:
        result=nav.generate({'paragraphs':[]},{'model':'fictional'},'fictional',None,None)
    return result,request.call_count


class CanonicalTests(unittest.TestCase):
    def test_scope_is_assigned_to_core_role_and_independent_clauses_without_extra_call(self):
        out,calls=generate(item(),raw('作者比较均值；较小SE提示更稳定。','解释稳定性差异。'))
        self.assertEqual(calls,1);self.assertEqual(out['coverage']['state'],'complete')
        record=out['paragraph_summaries'][0]
        self.assertIn('作者论述：较小SE',record['core_summary']);self.assertTrue(record['section_role'].startswith('原文中的作用：'))
        self.assertEqual(record['normalization']['original_role'],'解释稳定性差异。')
        self.assertFalse(quality.summary_errors(record,item()))

    def test_proof_language_is_retained_as_source_rhetoric_but_denial_is_not_reversed(self):
        i=item('The author claims this proves the hypothesis.')
        out,_=generate(i,raw('作者认为结果支持假设。','回应假设。'))
        self.assertEqual(out['coverage']['state'],'complete');record=out['paragraph_summaries'][0]
        self.assertIn('原文相关措辞：“proves”',record['section_role'])
        denied,_=generate(i,raw('作者明确说结果不能证明假设。','回应假设。'))
        self.assertEqual(denied['coverage']['state'],'partial')
        invented,_=generate(item('The author reports readings.'),raw('结果证明材料更稳定。','回应假设。'))
        self.assertEqual(invented['coverage']['state'],'partial')

    def test_reference_role_is_not_a_body_citation_claim_even_when_raw_role_asserts_one(self):
        i=item('Example, A. (2026). Fictional recording guide.','reference')
        out,calls=generate(i,raw('虚构记录指南条目。','为正文中相关论述提供来源。'))
        self.assertEqual(calls,1);record=out['paragraph_summaries'][0]
        self.assertEqual(record['section_role'],canonical.REFERENCE_ROLE);self.assertEqual(record['reference_citation_status'],'not_assessed')
        self.assertEqual(record['normalization']['original_role'],'为正文中相关论述提供来源。')
        bad,_=generate(i,raw('正文已经引用该记录指南。','为正文提供来源。'))
        self.assertEqual(bad['coverage']['state'],'partial')

    def test_reference_english_role_can_be_omitted_but_core_cannot_be_english_only(self):
        i=item('Example (2026). A fictional reference.','reference')
        out,_=generate(i,{'paragraph_id':'p3','core_summary':'虚构主题文献。'})
        self.assertEqual(out['coverage']['state'],'complete')
        bad,_=generate(i,raw('English only','English role'))
        self.assertEqual(bad['coverage']['state'],'partial')

    def test_changed_domain_digits_and_punctuation_in_a_model_quote_never_replace_source(self):
        source='Example (2026).\u00a0Gram Staining. Nih.gov. https://example.test/562156/.'
        i=item(source,'reference');wrong='Example (2025). Gram Staining! N.gov. https://example.test/56215/.'
        out,calls=generate(i,raw('关于染色的在线资料。','正文已引用。',quote=wrong))
        self.assertEqual(calls,1);record=out['paragraph_summaries'][0]
        self.assertEqual(record['quote'],source);self.assertNotIn('N.gov.',record['quote'])
        self.assertEqual(record['normalization']['model_quote_not_used'],wrong)
        self.assertTrue(canonical.evidence_valid(record['source_evidence'],'p3',source,source))
        self.assertIsNone(context.align_quote(wrong,source),'Literal matching itself must remain strict')

    def test_evidence_id_selects_exact_source_with_nonbreaking_spaces_and_astral_unicode(self):
        source='作者记录😀 A\u00a0B。';i=item(source)
        option=canonical.evidence_options('p3',source)[0]
        out,_=generate(i,raw('作者记录两个项目。','列出作者记录。',evidence_id=option['evidence_id'],quote='wrong literal'))
        record=out['paragraph_summaries'][0];self.assertEqual(record['quote'],source)
        self.assertEqual(record['source_evidence']['end'],len(source));self.assertEqual(record['source_evidence']['offset_unit'],'unicode_codepoint')

    def test_unknown_cross_paragraph_and_malformed_ids_do_not_fall_back_to_a_valid_literal(self):
        i=item();literal=i['text']
        for bad in ['other:q2000:0','p3:q2000:99',[],None]:
            r=raw('作者呈现观察。','交代作者观察。',quote=literal)
            if bad is not None:r['evidence_id']=bad
            else:r['evidence_id']=42
            out,_=generate(i,r);self.assertEqual(out['coverage']['state'],'partial',bad)

    def test_long_source_requires_an_explicit_valid_option_and_preserves_the_last_part(self):
        source=('A fictional sentence. '*180)+'The research purpose is at the end.'
        i=item(source);options=canonical.evidence_options('p3',source)
        self.assertGreater(len(options),1)
        out,_=generate(i,raw('作者在末尾提出研究目的。','交代作者的研究目的。',evidence_id=options[-1]['evidence_id']))
        self.assertEqual(out['coverage']['state'],'complete');record=out['paragraph_summaries'][0]
        self.assertIn('purpose is at the end',record['quote']);self.assertLessEqual(len(record['quote']),2000)
        without,_=generate(i,raw('作者叙述材料。','交代作者方法。',quote=source[:80]));self.assertEqual(without['coverage']['state'],'partial')

    def test_duplicate_targets_and_unsupported_reference_types_are_still_rejected(self):
        i=item('Example (2026). A fictional article. Nature Reviews Example.','reference')
        prepared=canonical.prepare_batch({'paragraph_summaries':[raw('虚构主题文献。'),raw('虚构主题文献。')]},[i])
        self.assertFalse(nav.validate_batch(prepared,[i]))
        out,_=generate(i,raw('该条目为一篇综述。','列出资料。'));self.assertEqual(out['coverage']['state'],'partial')

    def test_context_selection_uses_source_text_and_rejects_unknown_or_numeric_only_evidence(self):
        groups=[{'group_id':'g1','cells':[{'paragraph_id':'cell','text':'8'}]}]
        prose=[{'paragraph_id':'note','text':'The holder width is recorded as 8.'}]
        eid=canonical.evidence_options('note',prose[0]['text'],600)[0]['evidence_id']
        e={'group_id':'g1','paragraph_ids':['cell'],'meaning':'该记录为托架宽度。','section_role':'澄清基线。','evidence':[{'evidence_id':eid,'quote':'The number is 9.'}]}
        normalized=canonical.prepare_context({'table_interpretations':[e]});accepted,errors=context.validate_interpretations(normalized,groups,prose)
        self.assertFalse(errors);self.assertEqual(accepted['cell']['context_evidence'][0]['quote'],prose[0]['text'])
        e['evidence']=[{'evidence_id':'other:q600:0'}];self.assertTrue(context.validate_interpretations({'table_interpretations':[e]},groups,prose)[1])
        e['evidence']=[{'evidence_id':'cell:q600:0'}];self.assertIn('missing_explanatory_context',context.validate_interpretations({'table_interpretations':[e]},groups,prose)[1])


class CanonicalPreservationTests(unittest.TestCase):
    setUp=pipeline.NavigationPipelineTests.setUp
    tearDown=pipeline.NavigationPipelineTests.tearDown
    call=pipeline.NavigationPipelineTests.call
    configure=pipeline.NavigationPipelineTests.configure
    upload=pipeline.NavigationPipelineTests.upload
    ready=pipeline.NavigationPipelineTests.ready
    enqueue=pipeline.NavigationPipelineTests.enqueue

    def test_normalization_keeps_concurrent_confirmed_feedback_and_every_protected_field(self):
        r=self.ready();self.enqueue(r)
        def legacy(items,*args):
            current=self.call('reports/'+r['id'])
            saved=self.call('reports/'+r['id']+'/confirm',{'revision':current['revision'],'scores':current['scores'],'reviews':current['reviews'],'suggestion_edits':current['suggestion_edits'],'feedback':'Concurrent confirmed feedback','notes':current['notes'],'annotations':current['annotations']})
            self.expected={k:copy.deepcopy(saved.get(k)) for k in pipeline.PROTECTED}
            return {'paragraph_summaries':[{'paragraph_id':i['paragraph_id'],'core_summary':'概括研究对象与材料。','section_role':'交代研究背景。','quote':'wrong model quote'} for i in items]}
        with patch.object(nav,'request_batch',side_effect=legacy):jobs.run_one(None)
        final=self.call('reports/'+r['id']);self.assertEqual(final['navigation_job']['state'],'done')
        for k,v in self.expected.items():self.assertEqual(final.get(k),v,k)
        for s in final['navigation_analysis']['paragraph_summaries']:self.assertIn(s['quote'],s['source_text'])


if __name__=='__main__':unittest.main()
