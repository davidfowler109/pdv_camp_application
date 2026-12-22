import {createHash,randomUUID} from 'node:crypto';
import type {Database} from './database';
import {validRetentionDate} from './retention-preview.ts';

export const camperCleanupPolicy='camper-15m-24m-v1';
export type CleanupActor={kind:'staff'|'demo';tenantId?:string;objectId?:string;displayName:string};
export interface CleanupStore extends Database{transaction<T>(run:(tx:Database)=>Promise<T>):Promise<T>}
export type CleanupRecord={id:string;kind:'registration'|'archive';blocked:boolean;due:string;stage:'reduce'|'anonymize'};
type Summary={reduce:number;anonymize:number;blocked:number;limited:boolean};
const related=['camper_retention_hold','registration_signed_form','camper_insurance','camper_insurance_change','registration_review_event','camper_operation_correction','camp_transport_history','camper_placement_event','camper_placement','camper_departure','camper_arrival','scholarship_code','registration_payment','yappy_order'] as const;
const known=new Set(['registration','camp_week','camper_retention_archive','camper_cleanup_batch','camper_retention_statistics',...related]);
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const lock=async(tx:Database)=>tx.query('LOCK TABLE camp_week,registration,camper_retention_archive,camper_cleanup_batch,camper_retention_statistics,'+related.join(',')+' IN SHARE ROW EXCLUSIVE MODE');

function actionable(asOf:string,today:string){
  if(!validRetentionDate(asOf)||!validRetentionDate(today)||asOf>today)throw Error('date');
}

async function plan(tx:Database,week:number,asOf:string){
  if(!Number.isSafeInteger(week)||week<1)throw Error('invalid');
  // New FK dependencies must be reviewed explicitly before this policy can erase data.
  const dependencies=await tx.query<{name:string}>(`SELECT DISTINCT c.conrelid::regclass::text AS name FROM pg_constraint c
    WHERE c.contype='f' AND c.confrelid=ANY($1::regclass[])`,[['registration','camper_retention_archive',...related]]);
  if(dependencies.rows.some(r=>!known.has(r.name.replace(/^public\./,''))))throw Error('dependency');
  const rows=(await tx.query<CleanupRecord>(`
    SELECT r.id::text,'registration'::text AS kind,camper_retention_blocked(r.id) AS blocked,
      (w.ends_on+interval '15 months')::date::text AS due,
      CASE WHEN (w.ends_on+interval '2 years')::date<=$2::date THEN 'anonymize' ELSE 'reduce' END AS stage
    FROM registration r JOIN camp_week w ON w.id=r.week_id WHERE w.id=$1 AND w.ends_on IS NOT NULL
      AND (w.ends_on+interval '15 months')::date<=$2::date
    UNION ALL SELECT a.id::text,'archive',EXISTS(SELECT 1 FROM camper_retention_hold h WHERE h.archive_id=a.id AND h.released_at IS NULL),
      (a.week_end+interval '2 years')::date::text,'anonymize'
    FROM camper_retention_archive a WHERE a.week_id=$1 AND (a.week_end+interval '2 years')::date<=$2::date
    ORDER BY kind,id`,[week,asOf])).rows;
  const eligible=rows.filter(r=>!r.blocked),targets=eligible.slice(0,100);
  const summary:Summary={reduce:targets.filter(r=>r.stage==='reduce').length,anonymize:targets.filter(r=>r.stage==='anonymize').length,blocked:rows.filter(r=>r.blocked).length,limited:eligible.length>100};
  // MVCC versions bind the approval to all source/child changes without reading
  // personal answers or file bytes into the proposal, audit log or browser.
  const hash=createHash('sha256');hash.update(JSON.stringify({week,asOf,policy:camperCleanupPolicy,rows}));
  const version=await tx.query(`SELECT id,xmin::text AS revision FROM camp_week WHERE id=$1`,[week]);
  hash.update(JSON.stringify(version.rows));
  const ids=targets.map(r=>r.id);
  for(const table of ['registration','camper_retention_archive',...related]){
    const where=table==='registration'||table==='camper_retention_archive'?'id=ANY($1::uuid[])':table==='camper_retention_hold'?'registration_id=ANY($1::uuid[]) OR archive_id=ANY($1::uuid[])':'registration_id=ANY($1::uuid[])';
    const revisions=await tx.query(`SELECT xmin::text AS revision,ctid::text AS row_key FROM ${table} WHERE ${where} ORDER BY ctid`,[ids]);
    hash.update(table+JSON.stringify(revisions.rows));
  }
  return {targets,summary,fingerprint:hash.digest('hex')};
}

export async function prepareCamperCleanup(db:CleanupStore,week:number,asOf:string,today:string,actor:CleanupActor){
  actionable(asOf,today);
  return db.transaction(async tx=>{
    await lock(tx);const p=await plan(tx,week,asOf);
    if(!p.targets.length)throw Error('empty');
    const id=randomUUID();
    await tx.query('INSERT INTO camper_cleanup_batch(id,week_id,as_of,policy_version,fingerprint,summary,prepared_by) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb)',[id,week,asOf,camperCleanupPolicy,p.fingerprint,JSON.stringify(p.summary),JSON.stringify(actor)]);
    return {id,summary:p.summary};
  });
}

export async function placeCamperHold(db:CleanupStore,input:{reference:string;archive:boolean;category:string;reason:string;reviewOn:string},today:string,actor:CleanupActor){
  if(!['incident','finance','media','other'].includes(input.category)||!input.reason.trim()||input.reason.length>500||!validRetentionDate(input.reviewOn)||input.reviewOn<today)throw Error('invalid');
  const reference=input.reference.trim();
  if(input.archive?!uuid.test(reference):!/^PDV-[0-9A-F]{12}$/i.test(reference))throw Error('invalid');
  return db.transaction(async tx=>{
    await lock(tx);
    const target=(await tx.query<{id:string}>(input.archive?'SELECT id FROM camper_retention_archive WHERE id=$1':'SELECT id FROM registration WHERE payment_reference=$1',[input.archive?reference:reference.toUpperCase()])).rows[0];
    if(!target)throw Error('missing');
    const id=randomUUID();
    await tx.query(`INSERT INTO camper_retention_hold(id,${input.archive?'archive_id':'registration_id'},category,reason,review_on,placed_by) VALUES($1,$2,$3,$4,$5,$6::jsonb)`,[id,target.id,input.category,input.reason.trim(),input.reviewOn,JSON.stringify(actor)]);
    return {id};
  });
}

export async function releaseCamperHold(db:CleanupStore,id:string,reason:string,actor:CleanupActor){
  if(!uuid.test(id)||!reason.trim()||reason.length>500)throw Error('invalid');
  return db.transaction(async tx=>{await lock(tx);const result=await tx.query('UPDATE camper_retention_hold SET released_at=CURRENT_TIMESTAMP,released_by=$2::jsonb,release_reason=$3 WHERE id=$1 AND released_at IS NULL RETURNING id',[id,JSON.stringify(actor),reason.trim()]);if(!result.rows.length)throw Error('missing');return {id};});
}

type Archive={id:string;week_id:number;week_end:string;initials:string;age_band:string;intake_channel:string;place_status:string;participation:string;photo_permission:string|null;authorized_on:string;notice_version:string;signer_role:string;attended:boolean;departure_complete:boolean;arrival_method:string|null;departure_method:string|null};

async function sourceArchive(tx:Database,id:string):Promise<Archive>{
  const row=(await tx.query<Archive>(`SELECT r.id,r.week_id,w.ends_on::text AS week_end,
    upper(left(trim(r.first_name),1)||left(trim(r.last_name),1)) AS initials,
    CASE WHEN extract(year FROM age(COALESCE(w.starts_on,w.ends_on),r.date_of_birth)) BETWEEN 7 AND 11 THEN '7-11'
      WHEN extract(year FROM age(COALESCE(w.starts_on,w.ends_on),r.date_of_birth)) BETWEEN 12 AND 17 THEN '12-17'
      WHEN extract(year FROM age(COALESCE(w.starts_on,w.ends_on),r.date_of_birth))>=18 THEN '18+' ELSE 'other' END AS age_band,
    r.intake_channel,r.place_status,r.participation,r.photo_permission,r.authorized_on::text,r.notice_version,r.signer_role,
    (a.registration_id IS NOT NULL AND a.voided_at IS NULL) AS attended,
    (a.voided_at IS NULL AND d.registration_id IS NOT NULL AND (NOT d.handoff_required OR d.handoff_at IS NOT NULL)) AS departure_complete,
    CASE WHEN a.voided_at IS NULL THEN a.arrival_method END AS arrival_method,
    CASE WHEN a.voided_at IS NULL AND d.method='bus' THEN 'bus' WHEN a.voided_at IS NULL AND d.method IS NOT NULL THEN 'own' END AS departure_method
    FROM registration r JOIN camp_week w ON w.id=r.week_id LEFT JOIN camper_arrival a ON a.registration_id=r.id
      LEFT JOIN camper_departure d ON d.registration_id=r.id WHERE r.id=$1`,[id])).rows[0];
  return row;
}

async function statistics(tx:Database,a:Archive){
  // Both overall and coarse age totals are aggregate counters, never person rows.
  const season=Number(a.week_end.slice(0,4));
  for(const [week,band]of [[0,'all'],[a.week_id,'all'],[0,a.age_band]] as const){
    await tx.query(`INSERT INTO camper_retention_statistics(season,week_id,age_band,registrations,confirmed,attended,departures,bus_arrivals,bus_departures)
      VALUES($1,$2,$3,1,$4,$5,$6,$7,$8) ON CONFLICT(season,week_id,age_band) DO UPDATE SET
      registrations=camper_retention_statistics.registrations+1,confirmed=camper_retention_statistics.confirmed+excluded.confirmed,
      attended=camper_retention_statistics.attended+excluded.attended,departures=camper_retention_statistics.departures+excluded.departures,
      bus_arrivals=camper_retention_statistics.bus_arrivals+excluded.bus_arrivals,bus_departures=camper_retention_statistics.bus_departures+excluded.bus_departures`,
    [season,week,band,Number(a.place_status==='confirmed'),Number(a.attended),Number(a.departure_complete),Number(a.arrival_method==='bus'),Number(a.departure_method==='bus')]);
  }
}

export async function approveCamperCleanup(db:CleanupStore,id:string,today:string,actor:CleanupActor,confirmed:boolean){
  if(!confirmed||!uuid.test(id))throw Error('invalid');
  return db.transaction(async tx=>{
    await lock(tx);
    const batch=(await tx.query<{id:string;week_id:number;as_of:string;policy_version:string;fingerprint:string;status:string;expired:boolean}>("SELECT *,as_of::text,expires_at<=CURRENT_TIMESTAMP AS expired FROM camper_cleanup_batch WHERE id=$1 FOR UPDATE",[id])).rows[0];
    if(!batch)throw Error('missing');
    if(batch.status==='completed')return {status:'completed',replayed:true};
    if(batch.status!=='prepared'||batch.expired||batch.policy_version!==camperCleanupPolicy)throw Error('stale');
    actionable(batch.as_of,today);
    const p=await plan(tx,batch.week_id,batch.as_of);
    if(p.fingerprint!==batch.fingerprint){await tx.query("UPDATE camper_cleanup_batch SET status='stale',fingerprint=NULL WHERE id=$1",[id]);return {status:'stale'};}
    for(const target of p.targets){
      const a=target.kind==='registration'?await sourceArchive(tx,target.id):(await tx.query<Archive>('SELECT *,week_end::text,authorized_on::text FROM camper_retention_archive WHERE id=$1',[target.id])).rows[0];
      if(target.stage==='reduce'){
        const archiveId=randomUUID();
        await tx.query(`INSERT INTO camper_retention_archive(id,week_id,week_end,initials,age_band,intake_channel,place_status,participation,photo_permission,authorized_on,notice_version,signer_role,attended,departure_complete,arrival_method,departure_method)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,[archiveId,a.week_id,a.week_end,a.initials,a.age_band,a.intake_channel,a.place_status,a.participation,a.photo_permission,a.authorized_on,a.notice_version,a.signer_role,a.attended,a.departure_complete,a.arrival_method,a.departure_method]);
      }else await statistics(tx,a);
      if(target.kind==='registration'){
        for(const table of ['registration_signed_form','camper_insurance_change','camper_insurance','registration_review_event','camper_operation_correction','camp_transport_history','camper_placement_event','camper_placement','camper_departure','camper_arrival','camper_retention_hold'])await tx.query(`DELETE FROM ${table} WHERE registration_id=$1`,[target.id]);
        await tx.query('DELETE FROM registration WHERE id=$1',[target.id]);
      }else{
        await tx.query('DELETE FROM camper_retention_hold WHERE archive_id=$1',[target.id]);
        await tx.query('DELETE FROM camper_retention_archive WHERE id=$1',[target.id]);
      }
    }
    await tx.query("UPDATE camper_cleanup_batch SET status='completed',fingerprint=NULL,approved_by=$2::jsonb,completed_at=CURRENT_TIMESTAMP,result=$3::jsonb WHERE id=$1",[id,JSON.stringify(actor),JSON.stringify(p.summary)]);
    return {status:'completed',replayed:false,summary:p.summary};
  });
}
