export type CustomerContact={id:string;name:string;address:string;contact:string;phone:string;email:string};
const organizationKey=(value:string)=>value.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');
// Suggestions only: shared email addresses and similar names never establish identity.
export function matchingRentalCustomers<T extends Pick<CustomerContact,'id'|'name'|'email'>>(customers:T[],name:string,email:string,exclude?:string):T[]{
 const key=organizationKey(name),mail=email.trim().toLowerCase();
 return customers.filter(c=>{const candidate=organizationKey(c.name);return c.id!==exclude&&Boolean(mail&&c.email.trim().toLowerCase()===mail||key&&candidate&&(key===candidate||Math.min(key.length,candidate.length)>=6&&(key.includes(candidate)||candidate.includes(key))));});
}
