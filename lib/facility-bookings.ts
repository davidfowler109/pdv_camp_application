import type {Database} from "./database";
export type FacilityBooking={id:string;kind:"camp"|"event"|"visit"|"rental";name:string;start:string;end:string;blocked_until:string;rooms:string[]};
export async function facilityBookings(db:Database):Promise<FacilityBooking[]>{
 return (await db.query<FacilityBooking>(`SELECT * FROM (
       SELECT w.id::text AS id,'camp' AS kind,w.name,w.starts_on::text AS start,w.ends_on::text AS end,
         (w.ends_on+1)::text AS blocked_until,
         ARRAY(SELECT b.name || ' · ' || d.name FROM weekly_dorm wd JOIN dorm d ON d.id=wd.dorm_id
           JOIN building b ON b.id=d.building_id WHERE wd.week_id=w.id AND wd.in_service AND d.active ORDER BY b.name,d.id) AS rooms
       FROM camp_week w WHERE w.starts_on IS NOT NULL AND w.ends_on IS NOT NULL
       UNION ALL
       SELECT e.id::text,'event',e.name,to_char(e.starts_at,'YYYY-MM-DD"T"HH24:MI'),to_char(e.ends_at,'YYYY-MM-DD"T"HH24:MI'),
         to_char(e.ends_at+e.turnover_minutes*interval '1 minute','YYYY-MM-DD"T"HH24:MI'),
         ARRAY(SELECT b.name || ' · ' || d.name FROM event_room_reservation er JOIN dorm d ON d.id=er.dorm_id
           JOIN building b ON b.id=d.building_id WHERE er.event_id=e.id ORDER BY b.name,d.id)
       FROM special_event e WHERE e.cancelled_at IS NULL
       UNION ALL
       SELECT v.id::text,'visit',v.name,to_char(v.starts_at,'YYYY-MM-DD"T"HH24:MI'),to_char(v.ends_at,'YYYY-MM-DD"T"HH24:MI'),
         to_char(v.ends_at+v.turnover_minutes*interval '1 minute','YYYY-MM-DD"T"HH24:MI'),
         ARRAY(SELECT b.name || ' · ' || d.name FROM visit_room_reservation vr JOIN dorm d ON d.id=vr.dorm_id
           JOIN building b ON b.id=d.building_id WHERE vr.visit_id=v.id ORDER BY b.name,d.id)
       FROM church_visit v WHERE v.cancelled_at IS NULL
       UNION ALL
       SELECT r.id::text,'rental',r.name,to_char(r.starts_at,'YYYY-MM-DD"T"HH24:MI'),to_char(r.ends_at,'YYYY-MM-DD"T"HH24:MI'),
         to_char(r.ends_at+r.turnover_minutes*interval '1 minute','YYYY-MM-DD"T"HH24:MI'),
         ARRAY(SELECT b.name || ' · ' || d.name FROM rental_room_reservation rr JOIN dorm d ON d.id=rr.dorm_id JOIN building b ON b.id=d.building_id WHERE rr.rental_id=r.id ORDER BY b.name,d.id)
       FROM camp_rental r WHERE r.state IN ('confirmed','completed')
     ) bookings ORDER BY start,name,id`)).rows;
}
