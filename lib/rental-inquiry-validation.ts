import {rentalProblems,type RentalIssue} from './rental-validation.ts';
export function inquiryProblems(form:FormData):RentalIssue[]{
 const read=(key:string)=>typeof form.get(key)==='string'?String(form.get(key)).trim():'';
 const issues:RentalIssue[]=[];
 const limits:Record<string,number>={organization:160,address:500,contact:160,phone:80,email:254,name:160,notes:2000};
 for(const [key,max]of Object.entries(limits)){if(key!=='notes'&&!read(key))issues.push({field:key,code:'requiredField'});else if(read(key).length>max)issues.push({field:key,code:'invalidField'});}
 if(read('email')&&!/^\S+@\S+\.\S+$/.test(read('email')))issues.push({field:'email',code:'invalidField'});
 if(read('overnight')==='yes'&&!form.has('lodging'))issues.push({field:'lodging.male',code:'requiredField'});
 if(!['yes','no'].includes(read('overnight')))issues.push({field:'overnight',code:'requiredField'});
 if(read('consent')!=='yes')issues.push({field:'consent',code:'requiredField'});
 if(read('overnight')==='yes'&&Number(read('people'))<50)issues.push({field:'people',code:'minimumRental'});
 const booking=new FormData();for(const [key,value]of form.entries())booking.append(key,value);
 for(const [key,value]of Object.entries({operation:'save',actor:'Public inquiry',customer:'inquiry-contact',rate:'0',days:'1',turnover:'0'}))booking.set(key,value);
 try{const meals=JSON.parse(read('meals')||'[]');if(!Array.isArray(meals)||meals.length>1098)throw Error();booking.set('meals',JSON.stringify(meals.map(m=>({...m,unit_cents:0}))));}catch{issues.push({field:'meals',code:'invalidField'});booking.set('meals','[]');}
 issues.push(...rentalProblems(booking));
 if(form.has('lodging'))try{const lodging=JSON.parse(read('lodging'));if(lodging&&lodging.overnight!==(read('overnight')==='yes'))issues.push({field:'lodging.overnight',code:'invalidField'});}catch{}
 // Public inquiries request accommodation; they cannot allocate cabins.
 if(form.getAll('room').length)issues.push({field:'lodging.overnight',code:'invalidField'});
 if(read('start')&&read('end')&&Date.parse(read('end'))-Date.parse(read('start'))>366*86400000)issues.push({field:'end',code:'invalidField'});
 return issues.filter((issue,i,all)=>all.findIndex(p=>p.field===issue.field)===i);
}
