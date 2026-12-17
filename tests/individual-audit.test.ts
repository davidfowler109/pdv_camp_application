import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {PGlite} from "@electric-sql/pglite";
import {auditedDatabase} from "../lib/audited-database.ts";

test("audits bind immutable identity to each transaction, roll back with changes, and omit sensitive values", async()=>{
  const db=new PGlite();
  try {
    await db.exec("CREATE TABLE registration(id integer PRIMARY KEY, details text); CREATE TABLE composite_record(parent integer, child integer, PRIMARY KEY(parent,child)); CREATE TABLE weekly_housing(week_id integer,dorm_id integer,staff_id integer);");
    const migration=await readFile("db/053-individual-audit.sql","utf8");
    await db.exec(migration); await db.exec(migration); // upgrade is repeatable
    const actor={kind:"staff" as const,tenantId:"tenant",objectId:"00000000-0000-4000-8000-000000000001",displayName:"Reviewer",role:"leadership" as const};
    const staff=auditedDatabase(db,actor),publicDb=auditedDatabase(db,{kind:"public"});
    await staff.transaction(async tx=>{
      await tx.query("INSERT INTO registration VALUES(1,$1)",["PRIVATE_HEALTH_KEY"]);
      await tx.query("UPDATE registration SET details=$1 WHERE id=1",["PRIVATE_BEARER_KEY"]);
    });
    await assert.rejects(staff.transaction(async tx=>{await tx.query("INSERT INTO registration VALUES(2,'PRIVATE')");throw Error("rollback");}));
    await publicDb.query("INSERT INTO registration VALUES(3,'PRIVATE')");
    await staff.query("DELETE FROM registration WHERE id=1");
    await staff.query("INSERT INTO composite_record VALUES(1,1)");
    await staff.query("INSERT INTO weekly_housing VALUES(1,2,3)");
    const rows=(await db.query<Record<string, unknown>>("SELECT * FROM individual_audit ORDER BY id")).rows;
    assert.equal(rows.length,6);
    assert.deepEqual(rows.map(r=>r.actor_kind),["staff","staff","public","staff","staff","staff"]);
    assert.equal(rows[0].object_id,actor.objectId);assert.equal(rows[0].record_id,"1");
    assert.equal(rows[2].object_id,null);assert.equal(rows[4].record_id,null);
    assert.deepEqual(rows.map(r=>r.operation),["INSERT","UPDATE","INSERT","DELETE","INSERT","INSERT"]);
    assert.deepEqual(JSON.parse(String(rows[5].record_id)),{week_id:"1",dorm_id:"2",staff_id:"3"});
    assert.doesNotMatch(JSON.stringify(rows),/PRIVATE|BEARER|HEALTH/);
    assert.equal((await db.query<{actor: string}>("SELECT current_setting('pdv.audit_actor',true) AS actor")).rows[0].actor,"");
    assert.equal((await db.query<{n: number}>("SELECT count(*)::integer AS n FROM registration WHERE id=2")).rows[0].n,0);
  } finally { await db.close(); }
});


test("runtime database permissions allow triggered audits but deny direct history edits", async()=>{
  const db=new PGlite();
  try {
    await db.exec("CREATE TABLE registration(id integer PRIMARY KEY); CREATE ROLE audit_runtime NOLOGIN;");
    await db.exec(await readFile("db/053-individual-audit.sql","utf8"));
    await db.exec("GRANT USAGE ON SCHEMA public TO audit_runtime; GRANT INSERT,SELECT ON registration TO audit_runtime; GRANT SELECT ON individual_audit TO audit_runtime; SET ROLE audit_runtime;");
    const staff=auditedDatabase(db,{kind:"staff",tenantId:"tenant",objectId:"00000000-0000-4000-8000-000000000001",displayName:"Reviewer",role:"registration"});
    await staff.query("INSERT INTO registration VALUES(1)");
    assert.equal((await db.query<{n:number}>("SELECT count(*)::integer AS n FROM individual_audit")).rows[0].n,1);
    for(const sql of ["DELETE FROM individual_audit","UPDATE individual_audit SET display_name='Forged'","TRUNCATE individual_audit","INSERT INTO individual_audit(actor_kind,table_name,operation) VALUES('staff','registration','INSERT')"]){
      await assert.rejects(db.query(sql),/permission denied/);
    }
  } finally {await db.close();}
});
