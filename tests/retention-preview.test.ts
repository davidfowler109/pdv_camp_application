import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {retentionPreview,validRetentionDate} from '../lib/retention-preview.ts';

test('retention preview uses exact calendar milestones and never changes personal records or audit history',async()=>{
  const db=new PGlite();
  try{
    for(const file of (await readdir('db')).filter(n=>/^\d{3}-.+\.sql$/.test(n)).sort())await db.exec(await readFile('db/'+file,'utf8'));
    const week=async(name:string,end:string|null)=>(await db.query<{id:number}>("INSERT INTO camp_week(name,minimum_age,maximum_age,capacity,ends_on) VALUES($1,7,11,50,$2) RETURNING id",[name,end])).rows[0].id;
    const first=await week('Fictional old week','2024-11-30'),undated=await week('Fictional undated week',null);
    const add=async(id:string,w:number,received:string)=>db.query(`INSERT INTO registration(id,week_id,first_name,last_name,date_of_birth,gender_group,intake_channel,participation,notice_version,authorized_on,signer_role,signer_name,details,received_at)
      VALUES($1,$2,'PRIVATE_FIRST','PRIVATE_LAST','2015-01-01','female','online','pending','test','2024-01-01','guardian','PRIVATE_SIGNER','{"email":"PRIVATE_CONTACT","health":"PRIVATE_HEALTH"}',$3)`,[id,w,received]);
    const id='10000001-0000-4000-8000-000000000001',other='10000002-0000-4000-8000-000000000002';
    await add(id,first,'2024-01-01T05:00:00Z');await add(other,undated,'2024-01-31T23:59:00Z');
    await db.query("INSERT INTO camper_insurance(registration_id,government_id,nationality,recorded_by) VALUES($1,'PRIVATE_ID','PRIVATE_COUNTRY','Fictional staff')",[id]);
    await db.query("INSERT INTO registration_signed_form(id,registration_id,content_type,content) VALUES('00000000-0000-4000-8000-000000000003',$1,'application/pdf',decode('25504446','hex')),('00000000-0000-4000-8000-000000000004',$2,'application/pdf',decode('25504446','hex'))",[id,other]);
    await db.query("INSERT INTO registration_payment(id,registration_id,amount_cents,reference,recorded_by) VALUES('00000000-0000-4000-8000-000000000005',$1,100,'PRIVATE_PAYMENT','Fictional staff')",[id]);
    await db.query("INSERT INTO camper_arrival(registration_id,arrival_method,recorded_by) VALUES($1,'own','Fictional staff')",[id]);
    const snapshot=async()=>JSON.stringify((await db.query("SELECT jsonb_build_object('registrations',(SELECT jsonb_agg(r) FROM registration r),'insurance',(SELECT jsonb_agg(i) FROM camper_insurance i),'forms',(SELECT count(*) FROM registration_signed_form),'audit',(SELECT count(*) FROM individual_audit)) AS state")).rows);
    const before=await snapshot();
    const early=await retentionPreview(db,'2026-02-27');
    assert.equal(early.weeks.find(w=>w.week_id===first)!.reduce_candidates,0);
    const due=await retentionPreview(db,'2026-02-28'),row=due.weeks.find(w=>w.week_id===first)!;
    assert.equal(row.reduce_on,'2026-02-28');assert.equal(row.anonymize_on,'2026-11-30');
    assert.equal(row.reduce_candidates,1);assert.equal(row.anonymize_candidates,0);
    assert.equal(row.insurance_due,1);assert.equal(row.signed_forms_due,1);
    assert.equal(row.unresolved_arrivals,1);assert.equal(row.payment_dependencies,1);
    const missing=due.weeks.find(w=>w.week_id===undated)!;
    assert.equal(missing.missing_date,1);assert.equal(missing.reduce_candidates,0);assert.equal(missing.anonymize_candidates,0);
    assert.equal(missing.signed_forms_due,1); // existing attachment-only intake fallback
    const later=await retentionPreview(db,'2026-11-30'),old=later.weeks.find(w=>w.week_id===first)!;
    assert.equal(old.reduce_candidates,0);assert.equal(old.anonymize_candidates,1);
    assert.equal(due.inventory.find(r=>r.category==='camperPayments')!.records,1);
    assert.doesNotMatch(JSON.stringify(due),/PRIVATE_|00000000-0000/);
    assert.equal(await snapshot(),before);
    await assert.rejects(retentionPreview(db,"2026-01-01'; DELETE FROM registration;--"),/Invalid retention preview date/);
    assert.equal(await snapshot(),before);
  }finally{await db.close();}
});

test('retention dates reject malformed and impossible dates before querying',()=>{
  for(const date of ['','2026-02-29','2026-13-01','2026-01-01T00:00:00Z','1999-12-31','2100-01-01'])assert.equal(validRetentionDate(date),false,date);
  for(const date of ['2000-02-29','2024-02-29','2099-12-31'])assert.equal(validRetentionDate(date),true,date);
});
