import RentalAgreement from '../agreement/page';
export default function RentalQuote({params,searchParams}:{params:Promise<{locale:string}>;searchParams:Promise<{rental?:string;version?:string}>}){
 return RentalAgreement({params,searchParams:searchParams.then(q=>({...q,quote:'1'}))});
}
