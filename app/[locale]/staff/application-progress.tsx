import {applicationWorkflow,applicationWorkflowCopy,applicationNextStep,type ApplicationProgress} from '../../../lib/staff-application-workflow';
import {staffApplicationText} from '../../../lib/staff-application-copy';
export function StaffApplicationProgress({app,locale}:{app:ApplicationProgress;locale:'en'|'es'}){
 const t=applicationWorkflowCopy[locale],flow=applicationWorkflow(app);
 return <section className="card application-progress" aria-label={t.title}>
  <h3>{t.title}</h3><p className="muted">{t.help}</p>
  {flow.outcome?<p className="notice"><strong>{staffApplicationText(locale,flow.outcome)}</strong></p>:<ol className="application-milestones">{t.steps.map((label,i)=><li key={label} className={flow.status==='ready'?(flow.current===i?'complete final':'complete'):flow.current>i?'complete':flow.current===i?'current':'pending'} aria-current={flow.current===i?'step':undefined}><span className="milestone-dot" aria-hidden="true">{flow.current>i||flow.status==='ready'?'✓':i+1}</span><span>{label}</span></li>)}</ol>}
  <p><strong>{t.next}:</strong> {applicationNextStep(app,locale)}</p>
 </section>;
}
