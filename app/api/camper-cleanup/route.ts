import {currentRole,currentIdentity} from '../../../lib/session';
import {getDatabase} from '../../../lib/database';
import {hasApprovedOrigin} from '../../../lib/request-origin';
import {panamaDate} from '../../../lib/registration';
import {prepareCamperCleanup,approveCamperCleanup,placeCamperHold,releaseCamperHold,type CleanupActor} from '../../../lib/camper-cleanup';

const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow'};
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers});
async function actor():Promise<CleanupActor|null>{
  if(await currentRole()!=='leadership')return null;
  const identity=await currentIdentity();
  if(identity)return identity;
  if(process.env.PDV_LOCAL_DEMO==='1'&&process.env.PDV_TRUST_APP_SERVICE_AUTH!=='1'&&process.env.PDV_PRODUCTION_ACCESS!=='1')return {kind:'demo',displayName:'Local leadership demo'};
  return null;
}

export async function GET(request:Request){
  if(!await actor())return reply({status:'denied'},403);
  const week=Number(new URL(request.url).searchParams.get('week'));
  if(!Number.isSafeInteger(week)||week<1)return reply({status:'invalid'},400);
  try{
    const db=await getDatabase();
    const archives=(await db.query(`SELECT id,initials,age_band,week_end::text,(week_end+interval '2 years')::date::text AS remove_on FROM camper_retention_archive WHERE week_id=$1 ORDER BY archived_at,id LIMIT 100`,[week])).rows;
    const holds=(await db.query(`SELECT h.id,h.category,h.reason,h.review_on::text,h.archive_id,r.payment_reference AS reference,
      h.review_on<(CURRENT_TIMESTAMP AT TIME ZONE 'America/Panama')::date AS overdue
      FROM camper_retention_hold h LEFT JOIN registration r ON r.id=h.registration_id LEFT JOIN camper_retention_archive a ON a.id=h.archive_id
      WHERE h.released_at IS NULL AND COALESCE(r.week_id,a.week_id)=$1 ORDER BY h.review_on,h.id LIMIT 100`,[week])).rows;
    const files=(await db.query(`SELECT f.id,f.registration_id FROM registration_signed_form f JOIN registration r ON r.id=f.registration_id
      WHERE r.week_id=$1 AND EXISTS(SELECT 1 FROM camper_retention_hold h WHERE h.registration_id=r.id AND h.released_at IS NULL) ORDER BY f.id LIMIT 100`,[week])).rows;
    const batches=(await db.query(`SELECT id,as_of::text,summary,status,expires_at::text,result FROM camper_cleanup_batch WHERE week_id=$1 ORDER BY prepared_at DESC LIMIT 10`,[week])).rows;
    // Suppress sparse breakdowns and sparse outcome/complement cells. Never
    // expose individual archive rows as anonymous statistics.
    const statistics=(await db.query(`WITH totals AS (SELECT * FROM camper_retention_statistics WHERE week_id=0 AND age_band='all'),safe AS (
      SELECT s.* FROM camper_retention_statistics s JOIN totals t USING(season) WHERE t.registrations>=5 AND s.registrations>=5
      AND (s.week_id=0 AND s.age_band='all' OR
        s.week_id<>0 AND NOT EXISTS(SELECT 1 FROM camper_retention_statistics q WHERE q.season=s.season AND q.week_id<>0 AND q.registrations<5) OR
        s.age_band<>'all' AND NOT EXISTS(SELECT 1 FROM camper_retention_statistics q WHERE q.season=s.season AND q.age_band<>'all' AND q.registrations<5)))
      SELECT season,week_id,age_band,registrations,
        CASE WHEN confirmed IN (0,registrations) OR confirmed>=5 AND registrations-confirmed>=5 THEN confirmed END AS confirmed,
        CASE WHEN attended IN (0,registrations) OR attended>=5 AND registrations-attended>=5 THEN attended END AS attended,
        CASE WHEN departures IN (0,registrations) OR departures>=5 AND registrations-departures>=5 THEN departures END AS departures,
        CASE WHEN bus_arrivals IN (0,registrations) OR bus_arrivals>=5 AND registrations-bus_arrivals>=5 THEN bus_arrivals END AS bus_arrivals,
        CASE WHEN bus_departures IN (0,registrations) OR bus_departures>=5 AND registrations-bus_departures>=5 THEN bus_departures END AS bus_departures
      FROM safe ORDER BY season,week_id,age_band`)).rows;
    return reply({archives,holds,files,batches,statistics});
  }catch{return reply({status:'unavailable'},503);}
}

export async function POST(request:Request){
  const reviewer=await actor();if(!reviewer)return reply({status:'denied'},403);
  if(!hasApprovedOrigin(request))return reply({status:'denied'},403);
  if(Number(request.headers.get('content-length'))>8192)return reply({status:'invalid'},413);
  try{
    const reader=request.body?.getReader();if(!reader)return reply({status:'invalid'},400);
    const chunks:Uint8Array[]=[];let length=0;
    try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>8192){await reader.cancel();return reply({status:'invalid'},413);}chunks.push(value);}}finally{reader.releaseLock();}
    const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if(!body||typeof body!=='object')return reply({status:'invalid'},400);
    const db=await getDatabase(),today=panamaDate();
    if(body.op==='prepare')return reply(await prepareCamperCleanup(db,Number(body.week),String(body.asOf??''),today,reviewer));
    if(body.op==='approve')return reply(await approveCamperCleanup(db,String(body.id??''),today,reviewer,body.confirmed===true));
    if(body.op==='hold')return reply(await placeCamperHold(db,{reference:String(body.reference??''),archive:body.archive===true,category:String(body.category??''),reason:String(body.reason??''),reviewOn:String(body.reviewOn??'')},today,reviewer));
    if(body.op==='release')return reply(await releaseCamperHold(db,String(body.id??''),String(body.reason??''),reviewer));
    return reply({status:'invalid'},400);
  }catch(error){
    const status=error instanceof SyntaxError?'invalid':error instanceof Error?error.message:'';
    const expected=['date','invalid','empty','missing','stale','dependency'];
    return reply({status:expected.includes(status)?status:'unavailable'},status==='stale'?409:expected.includes(status)?400:503);
  }
}
