import {test} from "node:test";
import assert from "node:assert/strict";
import {departureChecklists,loadDepartureChecklist,type ChecklistCamper} from "../lib/departure-checklist.ts";
import {PGlite} from "@electric-sql/pglite";

const camper=(id:string,details:Record<string,string>,extra:Partial<ChecklistCamper>={}):ChecklistCamper=>({id,first_name:id,last_name:"Fixture",details,method:null,bus:null,pickup_name:null,recorded_at:null,departed_at:null,handoff_at:null,handoff_required:false,...extra});
test("departure print groups preserve every camper exactly once and prefer actual travel over planned travel",()=>{
  const rows=[
    camper("planned",{departure:"bus",departureVehicle:"Blue Bus",departureStop:"Westland"}),
    camper("moved",{departure:"bus",departureVehicle:"Blue Bus",departureStop:"Albrook"},{method:"bus",bus:"Bus 18"}),
    camper("picked-up",{departure:"bus",departureVehicle:"Blue Bus"},{method:"pickup",pickup_name:"Sample adult",recorded_at:"2027-01-23T17:00:00Z"}),
    camper("own",{departure:"own"}),
    camper("new-bus",{departure:"own"},{method:"bus",bus:"Extra Bus",departed_at:"2027-01-23T18:00:00Z",handoff_required:true}),
    camper("legacy",{departure:"bus",departureStop:"Old stop"}),
    camper("missing-plan",{}),
    camper("completed",{departure:"bus",departureVehicle:"Blue Bus"},{method:"bus",bus:"BLUE BUS",handoff_at:"2027-01-23T19:00:00Z"}),
  ];
  const groups=departureChecklists(rows,["Blue Bus","Bus 18","Empty Bus"]);
  assert.deepEqual(groups.flatMap(g=>g.campers.map(c=>c.id)).sort(),rows.map(c=>c.id).sort());
  assert.deepEqual(groups.find(g=>g.key==="bus:blue bus")!.campers.map(c=>c.id).sort(),["completed","planned"]);
  assert.equal(groups.find(g=>g.key==="bus:bus 18")!.campers[0].id,"moved");
  assert.equal(groups.find(g=>g.key==="bus:extra bus")!.campers[0].id,"new-bus");
  assert.deepEqual(groups.find(g=>g.key==="own")!.campers.map(c=>c.id).sort(),["own","picked-up"]);
  assert.deepEqual(groups.find(g=>g.key==="review")!.campers.map(c=>c.id).sort(),["legacy","missing-plan"]);
  assert.equal(groups.find(g=>g.key==="bus:empty bus")!.campers.length,0);
});
test("departure print sorts stops then surnames without confusing two routes serving the same location",()=>{
  const rows=[
    camper("z",{departure:"bus",departureVehicle:"Bus",departureStop:"Albrook",departureRoute:"Z"},{last_name:"Zulu"}),
    camper("a",{departure:"bus",departureVehicle:"Bus",departureStop:"Albrook",departureRoute:"A"},{last_name:"Zulu"}),
    camper("b",{departure:"bus",departureVehicle:"Bus",departureStop:"Albrook",departureRoute:"A"},{last_name:"Abel"}),
  ];
  assert.deepEqual(departureChecklists(rows,[])[0].campers.map(c=>c.id),["b","a","z"]);
});
test("departure checklist reads only the selected week's non-voided arrivals, including recorded departures",async()=>{
  const db=new PGlite();
  try {
    await db.exec(`CREATE TABLE registration(id text,first_name text,last_name text,details jsonb,week_id integer);
      CREATE TABLE camper_arrival(registration_id text,voided_at timestamptz);
      CREATE TABLE camper_departure(registration_id text,week_id integer,method text,bus_key text,pickup_name text,recorded_at timestamptz,handoff_at timestamptz,handoff_required boolean);
      CREATE TABLE return_bus(week_id integer,bus_key text,name text,departed_at timestamptz);
      INSERT INTO registration VALUES ('waiting','Waiting','Fixture','{}',1),('done','Done','Fixture','{}',1),('voided','Voided','Fixture','{}',1),('expected','Expected','Fixture','{}',1),('other','Other','Fixture','{}',2);
      INSERT INTO camper_arrival VALUES ('waiting',NULL),('done',NULL),('voided',CURRENT_TIMESTAMP),('other',NULL);
      INSERT INTO return_bus VALUES (1,'extra','Extra bus',CURRENT_TIMESTAMP);
      INSERT INTO camper_departure VALUES ('done',1,'bus','extra','Sample adult',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,true);`);
    const before=(await db.query('SELECT * FROM camper_departure')).rows;
    const rows=await loadDepartureChecklist(db,1);
    assert.deepEqual(rows.map(r=>r.id).sort(),['done','waiting']);
    assert.equal(rows.find(r=>r.id==='done')!.bus,'Extra bus');
    assert.ok(rows.find(r=>r.id==='done')!.handoff_at);
    assert.deepEqual((await db.query('SELECT * FROM camper_departure')).rows,before);
  }finally{await db.close();}
});
