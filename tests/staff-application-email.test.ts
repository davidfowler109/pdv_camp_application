import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {applicationWorkflow,applicationNextStep} from '../lib/staff-application-workflow.ts';
const hook=registerHooks({resolve(s,c,next){return next(s.startsWith('.')&&!/\.[a-z]+$/i.test(s)?s+'.ts':s,c);}});
const {staffApplicationEmail,staffApplicationEmailHtml}=await import('../lib/staff-application-email.ts');
hook.deregister();
const id='00000000-0000-4000-8000-000000000001',key='A'.repeat(43);
const app={id,season:2027,role:'volunteer',status:'submitted',ready:false,public_note:'Please confirm your available week.',data:{first:'Fictional',last:'Applicant',email:'fictional@example.test',medication:'PRIVATE_HEALTH',testimony:'PRIVATE_TESTIMONY',screeningNotes:'PRIVATE_REVIEW'}};
const link=(locale:string)=>`https://camp.example.test/${locale}/staff/apply?id=${id}&key=${key}`;
test('workflow distinguishes approval, applicant requirements, final review and readiness',()=>{
 assert.equal(applicationWorkflow({...app,status:'draft'}).current,-1);
 assert.equal(applicationWorkflow(app).current,1);
 assert.equal(applicationWorkflow({...app,status:'information'}).current,1);
 assert.equal(applicationWorkflow({...app,status:'approved'}).current,3);
 const submitted={...app,status:'approved',data:{...app.data,preparationSubmittedAt:'2026-12-14'}};
 assert.equal(applicationWorkflow(submitted).status,'preparationReceived');
 assert.match(applicationNextStep(submitted,'en'),/Awaiting final review/);
 assert.match(applicationNextStep({...app,status:'approved'},'en'),/Action needed/);
 assert.equal(applicationWorkflow({...submitted,ready:true}).current,4);
 for(const status of ['declined','withdrawn']){const flow=applicationWorkflow({...app,status});assert.equal(flow.current,-1);assert.equal(flow.outcome,status);}
});
test('bilingual emails cover every saved status without exposing application answers or private review notes',()=>{
 for(const locale of ['en','es'] as const)for(const status of ['draft','submitted','review','information','approved','declined','withdrawn','preparationReceived','ready']){
  const current={...app,status:status==='ready'||status==='preparationReceived'?'approved':status,ready:status==='ready',data:{...app.data,...(status==='preparationReceived'?{preparationSubmittedAt:'2026-12-14'}:{})}};
  const draft=staffApplicationEmail(current,locale,link(locale));
  assert.ok(draft.body.includes(link(locale)));assert.ok(draft.body.includes(app.public_note));assert.doesNotMatch(draft.body+draft.html,/PRIVATE_|undefined/);
  assert.ok(draft.html.includes('key='+key));assert.ok(draft.body.includes('90'));
 }
 assert.match(staffApplicationEmail({...app,status:'information'},'en',link('en')).body,/update the requested answers/);
 assert.match(staffApplicationEmail({...app,status:'approved'},'es',link('es')).body,/revisión final/);
});
test('email links must be applicant return links; edited messages and applicant notes stay escaped in HTML',()=>{
 for(const invalid of ['javascript:alert(1)',`https://camp.example.test/en/staff/reference/${id}?key=${key}`,link('en').replace(id,'00000000-0000-4000-8000-000000000002'),link('en').replace(key,'short')])assert.throws(()=>staffApplicationEmail(app,'en',invalid),/invalidLink/);
 const draft=staffApplicationEmail({...app,public_note:'<script>privateAttack()</script>'},'en',link('en'));
 assert.ok(draft.html.includes('&lt;script&gt;'));assert.ok(!draft.html.includes('<script>'));
 const edited=staffApplicationEmailHtml('<img src=x onerror=attack()>\n'+link('en'),'en',link('en'));
 assert.ok(edited.includes('&lt;img'));assert.ok(edited.includes('<a href='));
});
