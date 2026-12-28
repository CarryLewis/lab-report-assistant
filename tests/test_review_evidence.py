"""Full-document review evidence, never synthetic experimental facts or grading changes."""
import copy
import io
import json
import unittest
from unittest.mock import patch
import review_evidence as check
import pilot_backend as backend
import test_navigation_pipeline as pipeline


def report():
 return {'paragraphs':[{'id':'p1','text':'Three groups were recorded on 9 plates.'},{'id':'p2','text':'Methods did not describe the analysis here.'},{'id':'p3','text':'A two-sided t-test was reported in the Discussion.'}], 'assignment':{'rubric':{'criteria':[{'id':'m','name':'Methods','maximum_points':30}] }},'scores':{'m':20},'reviews':{'old':'accepted'},'feedback':'Keep feedback','annotations':[{'id':'a1','note':'Keep annotation'}],'notes':'PRIVATE NOTE'}
def finding(**kw):
 return {'id':'1','title':'Reporting detail','criterion_id':'m','kind':'issue','paragraph_ids':['p2'],'quote':'Methods did not describe the analysis here.','rationale':'The report does not state the procedure.','feedback':'Clarify the actual procedure.',**kw}
def audit(**kw):
 return {'finding_id':'1','verdict':'supported','claim_type':'reported_fact','evidence':[{'paragraph_id':'p1','quote':'Three groups were recorded on 9 plates.'}],'search_terms':[],'explanation':'Read source.',**kw}

class ReviewEvidenceTests(unittest.TestCase):
 def run_check(self,f=None,row=None,r=None,error=None):
  r=r or report();out={'findings':[f or finding(rationale='The source reports the procedure.')],'score_suggestions':[{'score':12}]};before=copy.deepcopy((r,out))
  with patch.object(check,'request_audit',side_effect=error,return_value={'checks':[row or audit()]}) as request:result=check.apply(out,r,{'model':'fixture'},'fake',None)
  self.assertEqual((r,out),before);return result,request
 def test_full_source_is_sent_without_private_grading_fields_or_rubric(self):
  out,request=self.run_check();payload=request.call_args.args[0]
  self.assertEqual([p['id'] for p in payload['paragraphs']],['p1','p2','p3']);self.assertEqual(len(out['findings']),1)
  text=json.dumps(payload);self.assertNotIn('PRIVATE NOTE',text);self.assertNotIn('scores',payload);self.assertNotIn('assignment',payload)
  self.assertEqual(out['score_suggestions'],[{'score':12}])
 def test_missing_reporting_is_not_assumed_to_mean_unperformed(self):
  out,_=self.run_check(f=finding(rationale='接种浓度未标准化。',feedback='请按实际记录说明接种浓度。'))
  self.assertFalse(out['findings']);self.assertIn('not_reported_is_not_not_performed',out['held_findings'][0]['evidence_verification']['reasons'])
 def test_invented_twelve_plate_example_is_held(self):
  out,_=self.run_check(f=finding(rationale='Clarification needed.',feedback='例如共12个平板。'))
  self.assertFalse(out['findings']);self.assertIn('unsupported_feedback_numbers',out['held_findings'][0]['evidence_verification']['reasons'])
 def test_evidence_elsewhere_blocks_a_global_absence_claim(self):
  out,_=self.run_check(f=finding(title='未报告检验类型'),row=audit(claim_type='source_omission',search_terms=['t-test']))
  self.assertFalse(out['findings']);self.assertIn('possible_contrary_evidence',out['held_findings'][0]['evidence_verification']['reasons'])
 def test_absence_requires_explicit_search_scope_and_locatable_support(self):
  for row in [audit(claim_type='source_omission'),audit(evidence=[{'paragraph_id':'p99','quote':'invented'}]),audit(verdict='unverified')]:
   out,_=self.run_check(f=finding(),row=row);self.assertFalse(out['findings'])
 def test_valid_textual_omission_remains_reporting_issue(self):
  out,_=self.run_check(f=finding(),row=audit(claim_type='source_omission',search_terms=['inoculum concentration','接种浓度']))
  self.assertEqual(len(out['findings']),1);self.assertEqual(out['review_verification']['state'],'complete')
 def test_network_failure_never_publishes_unverified_findings(self):
  out,_=self.run_check(error=ValueError('offline'));self.assertFalse(out['findings']);self.assertEqual(out['review_verification']['held'],1)
 def test_duplicate_checks_and_image_only_claims_are_held(self):
  r=report();raw={'findings':[finding(rationale='Details.') ]}
  with patch.object(check,'request_audit',return_value={'checks':[audit(),audit()]}):out=check.apply(raw,r,{},'',None)
  self.assertFalse(out['findings'])
  out,_=self.run_check(f=finding(object_id='v1'));self.assertFalse(out['findings'])
 def test_new_review_policy_is_integrated_without_changing_rubric(self):
  r=report();r['review_policy']=check.POLICY;r['assignment'].update(title='Fixture',instructions='Use actual source only.')
  raw={'summary':'Fixture','outline':[],'claims':[],'findings':[finding(rationale='Details.') ]}
  response=io.BytesIO(json.dumps({'choices':[{'finish_reason':'stop','message':{'content':json.dumps(raw)}}]}).encode());before=copy.deepcopy(r)
  with patch.object(backend,'KEY','fake'),patch.object(backend,'urlopen',return_value=response),patch.object(check,'request_audit',return_value={'checks':[audit()]}):out=backend.analyze(r,'deepseek',{'model':'fixture'},None)
  self.assertEqual(out['review_verification']['checked'],1);self.assertEqual(r,before)

class ReviewPolicyProtectionTests(unittest.TestCase):
 setUp=pipeline.NavigationPipelineTests.setUp
 tearDown=pipeline.NavigationPipelineTests.tearDown
 call=pipeline.NavigationPipelineTests.call
 configure=pipeline.NavigationPipelineTests.configure
 upload=pipeline.NavigationPipelineTests.upload
 ready=pipeline.NavigationPipelineTests.ready
 def test_new_upload_enables_policy_but_existing_review_is_not_rerun(self):
  r=self.ready();self.assertEqual(r['review_policy'],check.POLICY);before=copy.deepcopy(r)
  with patch.object(backend,'analyze',side_effect=AssertionError('Must preserve current review')):after=self.call('reports/'+r['id']+'/analyze',{'revision':r['revision'],'mode':'deepseek'})
  for k in ['scores','annotations','reviews','suggestion_edits','feedback','notes','analysis','assignment']:self.assertEqual(after.get(k),before.get(k),k)
 def test_held_candidates_cannot_enter_confirmed_student_export(self):
  r=self.ready();r['confirmed']=True;r['analysis']['held_findings']=[{'id':'hidden','title':'DO NOT EXPORT INVENTED FACT','feedback':'12 invented plates'}]
  package=backend.feedback_package(r)
  self.assertNotIn('DO NOT EXPORT',json.dumps(package));self.assertNotIn('12 invented plates',json.dumps(package))

if __name__=='__main__':unittest.main()
