import {dateParts} from './registration.ts';
export type PaymentStage={kind:'reservation'|'installment'|'final';amount:number;due:string|null};
export type RentalPaymentSchedule={version:1;total:number;arrival:string;stages:PaymentStage[]};
export type RentalPaymentProgress={paid:number;balance:number;retained:number;stages:(PaymentStage&{paid:number;remaining:number})[];next:(PaymentStage&{paid:number;remaining:number})|null};
export function rentalPaymentSchedule(total:number,start:string):RentalPaymentSchedule{
 const arrival=start.slice(0,10);if(!Number.isSafeInteger(total)||total<0||!dateParts(arrival))throw Error('Invalid payment schedule');
 // Never require an overpayment for a small or complimentary booking.
 const reservation=Math.min(15000,total),installment=Math.min(Math.round(total/2),total-reservation);
 const before=new Date(Date.parse(arrival+'T00:00:00Z')-14*86400000).toISOString().slice(0,10);
 return {version:1,total,arrival,stages:[{kind:'reservation',amount:reservation,due:null},{kind:'installment',amount:installment,due:before},{kind:'final',amount:total-reservation-installment,due:arrival}]};
}
export function rentalPaymentProgress(schedule:RentalPaymentSchedule,paid:number):RentalPaymentProgress{
 if(!Number.isSafeInteger(paid)||paid<0)throw Error('Invalid paid amount');
 let credit=paid;
 const stages=schedule.stages.map(s=>{const allocated=Math.min(credit,s.amount);credit-=allocated;return {...s,paid:allocated,remaining:s.amount-allocated};});
 return {paid,balance:Math.max(0,schedule.total-paid),retained:Math.max(0,paid-schedule.total),stages,next:stages.find(s=>s.remaining>0)??null};
}
