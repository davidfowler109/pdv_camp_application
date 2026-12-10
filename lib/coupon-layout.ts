export const couponFields=['week','code','amount','expiration'] as const;
export type CouponField=typeof couponFields[number];
export type CouponBox={x:number;y:number;width:number;height:number;size:number;color:string};
export type CouponLayout=Record<CouponField,CouponBox>;
export const couponPresets:Record<'children'|'youth',CouponLayout>={
 children:{week:{x:399,y:490,width:438,height:33,size:27,color:'#0C143A'},code:{x:400,y:548,width:437,height:34,size:34,color:'#0C143A'},amount:{x:499,y:602,width:151,height:24,size:27,color:'#FFFFFF'},expiration:{x:395,y:691,width:161,height:19,size:22,color:'#FFFFFF'}},
 youth:{week:{x:407,y:475,width:423,height:35,size:27,color:'#000000'},code:{x:410,y:541,width:420,height:36,size:34,color:'#000000'},amount:{x:491,y:602,width:169,height:24,size:27,color:'#000000'},expiration:{x:383,y:696,width:179,height:22,size:23,color:'#000000'}}
};
export function parseCouponLayout(input:unknown,width:number,height:number):CouponLayout{
 const result={} as CouponLayout;
 if(!input||typeof input!=='object')throw Error('layout');
 for(const key of couponFields){const f=(input as Record<string,CouponBox>)[key];
  if(!f||![f.x,f.y,f.width,f.height,f.size].every(Number.isInteger)||f.x<0||f.y<0||f.width<20||f.height<10||f.x+f.width>width||f.y+f.height>height||f.size<10||f.size>120||!/^#[0-9A-Fa-f]{6}$/.test(f.color))throw Error('layout');
  result[key]={x:f.x,y:f.y,width:f.width,height:f.height,size:f.size,color:f.color};
 }return result;
}
export function couponText(input:{start:string|null;end:string|null;season:number|null;expires:string|null;code:string;amount:number|null},locale:'en'|'es'){
 const fmt=(d:string)=>new Intl.DateTimeFormat(locale==='es'?'es-PA':'en-US',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z'));
 return {week:input.season?(locale==='es'?'CUALQUIER SEMANA ':'ANY WEEK ')+input.season:input.start&&input.end?fmt(input.start)+' – '+fmt(input.end):'',code:input.code,amount:input.amount===null?(locale==='es'?'Según la semana':'Varies by week'):(input.amount/100).toFixed(2),expiration:input.expires?fmt(input.expires):locale==='es'?'Sin vencimiento':'No expiration'};
}
