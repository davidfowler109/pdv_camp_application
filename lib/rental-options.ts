import type {RentalIssue} from './rental-validation.ts';
export type RentalLodging={overnight:boolean;male:number;female:number;roomGroups:Record<string,'male'|'female'>};
export const rentalServiceKeys=['bonfire','privateRoom','slideClimbing','snackShop','audiovisual'] as const;
export type RentalServiceChoices=Record<typeof rentalServiceKeys[number],boolean>&{cleaningDishwashing:true};
export function defaultRentalServices():RentalServiceChoices{return {bonfire:false,privateRoom:false,slideClimbing:false,snackShop:false,audiovisual:false,cleaningDishwashing:true};}
export function rentalOptionsProblems(form:FormData):RentalIssue[]{
 const issues:RentalIssue[]=[];
 // Missing fields from older saved records stay unrecorded; current forms always send these fields.
 if(form.has('lodging'))try{
  const l=JSON.parse(String(form.get('lodging')));
  if(!l||typeof l!=='object'||typeof l.overnight!=='boolean'){issues.push({field:'lodging.overnight',code:'requiredField'});}
  else{
   for(const key of ['male','female'] as const)if(!Number.isInteger(l[key])||l[key]<0||l[key]>10000)issues.push({field:'lodging.'+key,code:l[key]===null?'requiredField':'invalidField'});
   if(l.overnight&&Number.isInteger(l.male)&&Number.isInteger(l.female)&&l.male+l.female!==Number(form.get('people')))issues.push({field:'lodging.male',code:'lodgingTotal'});
   if(!l.overnight&&(l.male!==0||l.female!==0||form.getAll('room').length))issues.push({field:'lodging.overnight',code:'dayNoDorms'});
   const groups=l.roomGroups;
   if(!groups||typeof groups!=='object'||Array.isArray(groups)||Object.keys(groups).length>250)issues.push({field:'rooms',code:'invalidField'});
   else{
    const rooms=form.getAll('room').map(String);
    for(const id of rooms)if(!['male','female'].includes(groups[id]))issues.push({field:'roomGroup.'+id,code:'requiredField'});
    if(Object.keys(groups).some(id=>!rooms.includes(id)||!['male','female'].includes(groups[id])))issues.push({field:'rooms',code:'invalidField'});
   }
  }
 }catch{issues.push({field:'lodging.overnight',code:'invalidField'});}
 if(form.has('serviceChoices'))try{
  const s=JSON.parse(String(form.get('serviceChoices')));
  if(!s||typeof s!=='object'||rentalServiceKeys.some(k=>typeof s[k]!=='boolean')||s.cleaningDishwashing!==true||Object.keys(s).some(k=>![...rentalServiceKeys,'cleaningDishwashing'].includes(k as typeof rentalServiceKeys[number])))issues.push({field:'serviceChoices',code:'requiredServices'});
 }catch{issues.push({field:'serviceChoices',code:'invalidField'});}
 return issues;
}
export function normalizeRentalLodging(l:RentalLodging):RentalLodging{return {overnight:l.overnight,male:l.male,female:l.female,roomGroups:{...l.roomGroups}};}
export function normalizeRentalServices(s:RentalServiceChoices):RentalServiceChoices{return {...Object.fromEntries(rentalServiceKeys.map(k=>[k,s[k]])),cleaningDishwashing:true} as RentalServiceChoices;}
export function rentalGenderCapacity(l:RentalLodging,rooms:{id:number;beds:number}[]){
 return {male:rooms.filter(r=>l.roomGroups[String(r.id)]==='male').reduce((s,r)=>s+r.beds,0),female:rooms.filter(r=>l.roomGroups[String(r.id)]==='female').reduce((s,r)=>s+r.beds,0)};
}
