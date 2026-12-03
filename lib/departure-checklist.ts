import type { Database } from "./database.ts";

export type ChecklistCamper = {
  id:string; first_name:string; last_name:string; details:Record<string,string>;
  method:"bus"|"pickup"|"home"|"self"|null; bus:string|null; pickup_name:string|null;
  recorded_at:Date|string|null; departed_at:Date|string|null; handoff_at:Date|string|null;
  handoff_required:boolean;
};
export type ChecklistGroup = {key:string; kind:"bus"|"own"|"review"; name:string; campers:ChecklistCamper[]};
const vehicleKey=(name:string)=>name.trim().toLocaleLowerCase("en-US");

// Actual travel takes precedence over the saved plan. Every checked-in camper
// appears exactly once, including completed departures and incomplete plans.
export function departureChecklists(campers:ChecklistCamper[], vehicles:string[]):ChecklistGroup[] {
  const groups=new Map<string,ChecklistGroup>();
  function bus(name:string) {
    const key="bus:"+vehicleKey(name);
    if(!groups.has(key))groups.set(key,{key,kind:"bus",name:name.trim(),campers:[]});
    return groups.get(key)!;
  }
  for(const vehicle of vehicles)if(vehicle.trim())bus(vehicle);
  const own:ChecklistGroup={key:"own",kind:"own",name:"",campers:[]};
  const review:ChecklistGroup={key:"review",kind:"review",name:"",campers:[]};
  for(const camper of campers) {
    const vehicle=camper.method==="bus"?camper.bus:camper.details.departureVehicle;
    if(camper.method && camper.method!=="bus" || !camper.method && camper.details.departure==="own")own.campers.push(camper);
    else if((camper.method==="bus" || camper.details.departure==="bus") && vehicle?.trim())bus(vehicle).campers.push(camper);
    else review.campers.push(camper);
  }
  const stop=(camper:ChecklistCamper)=>["departureStop","departureTime","departureRoute","departureVehicle"].map(key=>camper.details[key]??"").join(" · ");
  const compare=(a:ChecklistCamper,b:ChecklistCamper)=>a.last_name.localeCompare(b.last_name,"es") || a.first_name.localeCompare(b.first_name,"es") || a.id.localeCompare(b.id);
  const result=[...groups.values()].sort((a,b)=>a.name.localeCompare(b.name,"es",{numeric:true}));
  result.push(own);
  if(review.campers.length)result.push(review);
  for(const group of result)group.campers.sort((a,b)=>(group.kind==="own"?0:stop(a).localeCompare(stop(b),"es"))||compare(a,b));
  return result;
}

export async function loadDepartureChecklist(db:Database,week:number) {
  return (await db.query<ChecklistCamper>(`SELECT r.id,r.first_name,r.last_name,r.details,
    d.method,b.name AS bus,d.pickup_name,d.recorded_at,b.departed_at,d.handoff_at,
    COALESCE(d.handoff_required,false) AS handoff_required
    FROM registration r JOIN camper_arrival a ON a.registration_id=r.id AND a.voided_at IS NULL
    LEFT JOIN camper_departure d ON d.registration_id=r.id
    LEFT JOIN return_bus b ON b.week_id=d.week_id AND b.bus_key=d.bus_key
    WHERE r.week_id=$1`,[week])).rows;
}
