import type {Locale} from './copy';
import type {Role} from './session';

const sections = {
  overview: {route:'/overview', week:false, en:'Camp overview', es:'Resumen del campamento'},
  registrations: {route:'/intake', week:false, en:'Registrations', es:'Inscripciones'},
  scholarships: {route:'/intake/scholarships', week:true, en:'Scholarships', es:'Becas'},
  'check-in': {route:'/check-in', week:true, en:'Check-in', es:'Llegada'},
  departure: {route:'/departure', week:true, en:'Departure', es:'Salida'},
  health: {route:'/health', week:true, en:'Camper health', es:'Salud de campistas'},
  'rental-meals': {route:'/rentals/meals', week:false, en:'Meal Plan', es:'Plan de comidas'},
  week: {route:'', week:true, en:'Week setup', es:'Preparar la semana'},
  housing: {route:'/housing', week:true, en:'Housing', es:'Alojamiento'},
  staff: {route:'/staff', week:true, en:'Staff', es:'Personal'},
  facilities: {route:'/facilities', week:false, en:'Facilities calendar', es:'Calendario'},
  'church-visits': {route:'/church-visits', week:false, en:'Church visits', es:'Visitas de iglesias'},
  events: {route:'/events', week:false, en:'Special events', es:'Eventos especiales'},
  rentals: {route:'/rentals', week:false, en:'Camp Rental', es:'Alquiler del campamento'},
  audit: {route:'/audit', week:false, en:'Change history', es:'Historial de cambios'},
  retention: {route:'/retention', week:false, en:'Data retention', es:'Conservación de datos'},
} as const;
export type StaffNavSection = keyof typeof sections;

const groups: {id:string; en:string; es:string; items:readonly StaffNavSection[]}[] = [
  {id:'operations', en:'Camp operations', es:'Operaciones del campamento', items:['overview','registrations','scholarships','check-in','departure','health','rental-meals']},
  {id:'setup', en:'Camp setup', es:'Configuración del campamento', items:['week','housing','staff','facilities']},
  {id:'activities', en:'Other activities', es:'Otras actividades', items:['church-visits','events','rentals']},
  {id:'administration', en:'Administration', es:'Administración', items:['audit','retention']},
];

// Preserve menu visibility; server-side pages and actions still enforce access.
function visible(section:StaffNavSection, role:Role|null):boolean {
  if(section==='rental-meals')return role==='leadership'||role==='kitchen';
  if(section==='health')return role==='leadership'||role==='health'||role==='kitchen';
  if(['staff','events','church-visits','rentals','audit','retention'].includes(section))return role==='leadership';
  return role==='leadership'||role==='registration';
}

export function staffNavigation(locale:Locale,role:Role|null,week?:number){
  return groups.map(group=>{
    const order:readonly StaffNavSection[]=role==='kitchen'&&group.id==='operations'?['rental-meals','health']:group.items;
    return {id:group.id,label:group[locale],items:order.filter(key=>visible(key,role)).map(key=>{
      const section=sections[key];
      const label=key==='health'&&role==='kitchen'?(locale==='es'?'Alergias alimentarias':'Food allergies'):section[locale];
      return {key,label,href:'/'+locale+section.route+(week&&section.week?'?week='+week:'')};
    })};
  }).filter(group=>group.items.length>0);
}
