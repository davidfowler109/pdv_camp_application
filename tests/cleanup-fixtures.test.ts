import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {prepareCamperCleanup,approveCamperCleanup} from '../lib/camper-cleanup.ts';

test('dedicated cleanup fixtures preserve regular examples and never resurrect completed test records',async()=>{
 const db=new PGlite();
 try{
  for(const file of (await readdir('db')).filter(n=>/^\d{3}-.+\.sql$/.test(n)).sort())await db.exec(await readFile('db/'+file,'utf8'));
  await db.exec(await readFile('db/fictional-seed.sql','utf8'));
  const regular=JSON.stringify((await db.query('SELECT * FROM camp_week ORDER BY id')).rows);
  const fixtures=await readFile('db/fictional-cleanup-fixtures.sql','utf8');
  await db.exec(fixtures);
  assert.equal(JSON.stringify((await db.query('SELECT * FROM camp_week WHERE id<905401 ORDER BY id')).rows),regular);
  assert.equal((await db.query('SELECT * FROM registration')).rows.length,32);
  const actor={kind:'demo' as const,displayName:'Fictional tester'};
  for(const week of [905401,905402,905403,905404]){
   const proposal=await prepareCamperCleanup(db,week,'2026-12-21','2026-12-21',actor);
   const reduce=week%2===1;
   assert.equal(proposal.summary.reduce,reduce?6:0);assert.equal(proposal.summary.anonymize,reduce?0:6);
   assert.equal(proposal.summary.blocked,reduce?3:1);
  }
  const run=await prepareCamperCleanup(db,905401,'2026-12-21','2026-12-21',actor);
  await approveCamperCleanup(db,run.id,'2026-12-21',actor,true);
  await db.exec(fixtures);
  assert.equal((await db.query('SELECT * FROM registration WHERE week_id=905401')).rows.length,3);
  assert.equal((await db.query('SELECT * FROM camper_retention_archive WHERE week_id=905401')).rows.length,6);
  assert.equal((await db.query('SELECT * FROM registration WHERE week_id=905403')).rows.length,9);
  assert.equal(JSON.stringify((await db.query('SELECT * FROM camp_week WHERE id<905401 ORDER BY id')).rows),regular);
 }finally{await db.close();}
});
