import assert from "node:assert/strict";
import {test} from "node:test";
import {readFile,readdir} from "node:fs/promises";
import {randomUUID} from "node:crypto";
import {PGlite} from "@electric-sql/pglite";
import {saveCabinGroup,type CabinGroupInput} from "../lib/cabin-group-save.ts";
import {loadCabinPlanning} from "../lib/cabin-planning.ts";

test("cabin selections are exclusive, revision checked, and preserve occupied cabins and weekly resources",async()=>{
  const db=new PGlite();
  try {
    for(const file of (await readdir("db")).filter(name=>/^\d{3}-.+\.sql$/.test(name)).sort())await db.exec(await readFile("db/"+file,"utf8"));
    await db.exec(`INSERT INTO camp_week(id,name,minimum_age,maximum_age,capacity,starts_on,ends_on)
      VALUES(1,'Fictional week',7,12,200,'2027-01-12','2027-01-16');
      INSERT INTO building(id,name) VALUES(1,'Sample');
      INSERT INTO dorm(id,building_id,name,physical_beds) VALUES(1,1,'One',14),(2,1,'Two',12),(3,1,'Three',12),(4,1,'Four',12);
      INSERT INTO weekly_dorm(week_id,dorm_id,minimum_age,maximum_age,usable_beds,guest_beds,gender_group,in_service) VALUES(1,1,7,12,13,1,'female',true);
      INSERT INTO staff_member(id,name,team_role,adult) VALUES(1,'Leader one','guide',true),(2,'Leader two','guide',true);
      INSERT INTO weekly_dorm_staff(week_id,dorm_id,staff_id,assignment_role) VALUES(1,1,1,'guide'),(1,1,2,'guide');`);
    const input:CabinGroupInput={week:1,min:7,max:8,group:"female",rooms:[1,2],revision:0,confirmChanges:false};
    const save=(change:Partial<CabinGroupInput>={})=>db.transaction(tx=>saveCabinGroup(tx,{...input,...change}));
    assert.equal((await save()).status,"confirmChanges");
    assert.equal((await db.query("SELECT * FROM weekly_cabin_plan")).rows.length,0);
    const saved=await save({confirmChanges:true});assert.equal(saved.status,"saved");assert.equal(saved.revision,1);
    const config=(await db.query<{usable_beds:number;guest_beds:number;minimum_age:number;maximum_age:number}>("SELECT * FROM weekly_dorm WHERE week_id=1 AND dorm_id=1")).rows[0];
    assert.deepEqual([config.usable_beds,config.guest_beds,config.minimum_age,config.maximum_age],[13,1,7,8]);
    assert.equal((await db.query("SELECT * FROM weekly_dorm_staff")).rows.length,2);
    const plan=(await loadCabinPlanning(db,1,"2026-11-26"))!;
    assert.equal(plan.bands[0].selectedBeds,20);assert.equal(plan.bands[0].selected.length,2);
    assert.equal((await save({revision:0,rooms:[]})).status,"stale");
    assert.equal((await save({group:"male",revision:1})).status,"conflict");
    assert.equal((await save({revision:1,rooms:[3,3]})).status,"invalid");
    assert.equal((await save({revision:1,min:8,max:9})).status,"invalid");
    await db.exec("UPDATE dorm SET active=false WHERE id=3");
    assert.equal((await save({revision:1,rooms:[3]})).status,"invalid");
    // Failure must not release the saved cabins.
    assert.equal((await db.query("SELECT * FROM weekly_cabin_plan")).rows.length,2);
    const camper=randomUUID();
    await db.query(`INSERT INTO registration(id,week_id,first_name,last_name,date_of_birth,gender_group,intake_channel,participation,notice_version,authorized_on,signer_role,signer_name,details)
      VALUES($1,1,'Fictional','Camper','2020-01-01','female','online','granted','pilot-2','2026-11-26','guardian','Sample guardian','{}')`,[camper]);
    await db.query("INSERT INTO camper_arrival(registration_id,arrival_method,recorded_by) VALUES($1,'own','Sample staff')",[camper]);
    await db.query("INSERT INTO camper_placement(registration_id,week_id,dorm_id) VALUES($1,1,1)",[camper]);
    assert.equal((await save({revision:1,rooms:[2]})).status,"occupied");
    assert.equal((await save({revision:1,rooms:[1]})).status,"saved");
    assert.equal((await db.query("SELECT * FROM camper_placement WHERE registration_id=$1 AND dorm_id=1",[camper])).rows.length,1);
    // Released, empty cabin can now be designated to a different group.
    assert.equal((await save({group:"male",revision:2,rooms:[2],confirmChanges:true})).status,"saved");
    assert.equal((await save({revision:3,rooms:[4]})).status,"occupied");
    await db.exec("UPDATE camp_week SET starts_on=NULL,ends_on=NULL WHERE id=1");
    assert.equal((await save({revision:3,rooms:[1,4]})).status,"datesNeeded");
  } finally {await db.close();}
});

test("choosing a cabin rejects overlapping facility reservations and incompatible checked-in campers",async()=>{
  const db=new PGlite();
  try {
    for(const file of (await readdir("db")).filter(name=>/^\d{3}-.+\.sql$/.test(name)).sort())await db.exec(await readFile("db/"+file,"utf8"));
    await db.exec(`INSERT INTO camp_week(id,name,minimum_age,maximum_age,capacity,starts_on,ends_on) VALUES
      (1,'Fictional',7,12,200,'2027-01-12','2027-01-16'),(2,'Other camp',7,12,200,'2027-01-13','2027-01-15');
      INSERT INTO building(id,name) VALUES(1,'Sample');INSERT INTO dorm(id,building_id,name,physical_beds) VALUES(1,1,'Cabin',12);
      INSERT INTO weekly_dorm(week_id,dorm_id,minimum_age,maximum_age,usable_beds,guest_beds,gender_group,in_service) VALUES(2,1,7,12,12,0,'male',true);`);
    const input:CabinGroupInput={week:1,min:7,max:8,group:"female",rooms:[1],revision:0,confirmChanges:true};
    assert.equal((await db.transaction(tx=>saveCabinGroup(tx,input))).status,"facilityConflict");
    assert.equal((await db.query("SELECT * FROM weekly_cabin_plan")).rows.length,0);
    await db.exec("DELETE FROM weekly_dorm WHERE week_id=2");
    await db.exec("INSERT INTO weekly_dorm(week_id,dorm_id,minimum_age,maximum_age,usable_beds,guest_beds,gender_group,in_service) VALUES(1,1,7,12,12,0,'female',true)");
    const id=randomUUID();await db.query(`INSERT INTO registration(id,week_id,first_name,last_name,date_of_birth,gender_group,intake_channel,participation,notice_version,authorized_on,signer_role,signer_name,details)
      VALUES($1,1,'Fictional','Older','2015-01-01','female','online','granted','pilot-2','2026-11-26','guardian','Sample guardian','{}')`,[id]);
    await db.query("INSERT INTO camper_arrival(registration_id,arrival_method,recorded_by) VALUES($1,'own','Sample')",[id]);
    await db.query("INSERT INTO camper_placement(registration_id,week_id,dorm_id) VALUES($1,1,1)",[id]);
    assert.equal((await db.transaction(tx=>saveCabinGroup(tx,input))).status,"occupied");
    assert.equal((await db.query<{maximum_age:number}>("SELECT maximum_age FROM weekly_dorm WHERE week_id=1 AND dorm_id=1")).rows[0].maximum_age,12);
  } finally {await db.close();}
});
