import sharp from 'sharp';
import JSZip from 'jszip';
import {createHash,randomUUID} from 'node:crypto';
import path from 'node:path';
import type {Database} from './database';
import {couponFields,parseCouponLayout,couponText,type CouponLayout} from './coupon-layout.ts';

export type CouponTemplate={id:string;family_id:string;version:number;name:string;age_group:string;active:boolean;width:number;height:number;layout:CouponLayout;image:Uint8Array};
export const couponTemplateColumns='id,family_id,version,name,age_group,active,width,height,layout';
const esc=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export async function couponImage(image:Uint8Array,layout:CouponLayout,values:Record<string,string>){
 const meta=await sharp(image,{limitInputPixels:4_000_000}).metadata();
 const width=meta.width!,height=meta.height!;parseCouponLayout(layout,width,height);
 const overlays=[];
 for(const key of couponFields){const box=layout[key];let layer:Buffer|undefined;
  for(let size=box.size;size>=10;size--){
   const rendered=await sharp({text:{text:`<span foreground="${box.color}">${esc(values[key])}</span>`,font:`Noto Sans Bold ${size}`,fontfile:path.resolve('public/fonts/NotoSans-Bold.ttf'),rgba:true,dpi:72}}).png().toBuffer({resolveWithObject:true});
   if(rendered.info.width<=box.width&&rendered.info.height<=box.height){layer=rendered.data;overlays.push({input:layer,left:Math.round(box.x+(box.width-rendered.info.width)/2),top:Math.round(box.y+(box.height-rendered.info.height)/2)});break;}
  }if(!layer)throw Error('textTooLong');
 }
 return sharp(image,{limitInputPixels:4_000_000}).composite(overlays).flatten({background:'#FFFFFF'}).jpeg({quality:90,chromaSubsampling:'4:4:4'}).toBuffer();
}
export async function normalizeCouponImage(input:Uint8Array){
 if(input.byteLength>6_000_000)throw Error('image');
 const meta=await sharp(input,{limitInputPixels:4_000_000}).metadata();
 if(!['png','jpeg'].includes(meta.format??'')||!meta.width||!meta.height||meta.width<400||meta.height<400||meta.width>2000||meta.height>2000||(meta.pages??1)!==1)throw Error('image');
 return {image:await sharp(input,{limitInputPixels:4_000_000}).png().toBuffer(),width:meta.width,height:meta.height};
}
export async function saveCouponTemplate(tx:Database,input:{name:string;ageGroup:string;family:string;actor:string;image:Uint8Array;layout:unknown}){
 if(!input.name.trim()||input.name.length>100||input.ageGroup.length>100||!input.actor.trim()||input.actor.length>100)throw Error('invalid');
 const asset=await normalizeCouponImage(input.image);const layout=parseCouponLayout(input.layout,asset.width,asset.height);
 let family=input.family||randomUUID(),version=1;
 if(input.family){
  const first=(await tx.query('SELECT id FROM scholarship_coupon_template WHERE family_id=$1 ORDER BY version LIMIT 1 FOR UPDATE',[family])).rows[0];
  if(!first)throw Error('invalid');
  version=Number((await tx.query<{n:number}>('SELECT max(version)::integer AS n FROM scholarship_coupon_template WHERE family_id=$1',[family])).rows[0].n)+1;
 }
 const id=randomUUID();await tx.query('INSERT INTO scholarship_coupon_template(id,family_id,version,name,age_group,image,width,height,layout,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10)',[id,family,version,input.name.trim(),input.ageGroup.trim(),asset.image,asset.width,asset.height,JSON.stringify(layout),input.actor.trim()]);return id;
}
export async function selectWeekCouponTemplate(tx:Database,week:number,template:string|null,expected:string|null){
 const w=(await tx.query<{coupon_template_id:string|null}>('SELECT coupon_template_id FROM camp_week WHERE id=$1 FOR UPDATE',[week])).rows[0];
 if(!w||w.coupon_template_id!==expected)throw Error('conflict');
 if(template&&!(await tx.query('SELECT id FROM scholarship_coupon_template WHERE id=$1 AND active',[template])).rows.length)throw Error('invalid');
 await tx.query('UPDATE camp_week SET coupon_template_id=$2 WHERE id=$1',[week,template]);
}
type CouponSource={distributor:string;season_year:number|null;week_id:number|null;expires_on:string|null;fee_snapshot:{week:number;fee:number|null}[]|null;start:string|null;end:string|null;fee_cents:number|null;coupon_template_id:string|null};
export async function generateCouponPackage(tx:Database,batch:string,seasonTemplate:string,locale:'en'|'es',actor:string){
 if(!actor.trim()||actor.length>100)throw Error('invalid');
 const b=(await tx.query<CouponSource>(`SELECT b.distributor,b.season_year,b.week_id,b.expires_on::text,b.fee_snapshot,w.starts_on::text AS start,w.ends_on::text AS end,w.fee_cents,w.coupon_template_id FROM scholarship_batch b LEFT JOIN camp_week w ON w.id=b.week_id WHERE b.id=$1 FOR UPDATE OF b`,[batch])).rows[0];
 if(!b)throw Error('invalid');
 const template=b.season_year?seasonTemplate:b.coupon_template_id;
 if(!template)throw Error('chooseTemplate');
 const t=(await tx.query<CouponTemplate>('SELECT * FROM scholarship_coupon_template WHERE id=$1 AND active',[template])).rows[0];
 if(!t)throw Error('chooseTemplate');
 if(!b.season_year&&(!b.start||!b.end))throw Error('dates');
 const codes=(await tx.query<{code:string;value_cents:number}>('SELECT code,value_cents FROM scholarship_code WHERE batch_id=$1 AND registration_id IS NULL ORDER BY code',[batch])).rows;
 if(!codes.length||b.expires_on&&b.expires_on<(await tx.query<{today:string}>("SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'America/Panama')::date::text AS today")).rows[0].today)throw Error('noCodes');
 const fees=b.fee_snapshot??(b.week_id?[{week:b.week_id,fee:b.fee_cents}]:[]);
 if(!fees.length||fees.some(f=>f.fee===null))throw Error('fee');
 const values=codes.map(c=>{const amounts=fees.map(f=>Math.max(0,f.fee!-c.value_cents));return couponText({start:b.start,end:b.end,season:b.season_year,expires:b.expires_on,code:c.code,amount:amounts.every(a=>a===amounts[0])?amounts[0]:null},locale);});
 const snapshot={batch,distributor:b.distributor,template:t.id,templateVersion:t.version,locale,start:b.start,end:b.end,season:b.season_year,expiration:b.expires_on,fees,codes,values};
 const fingerprint=createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');
 const existing=(await tx.query<{id:string}>('SELECT id FROM scholarship_coupon_package WHERE batch_id=$1 AND fingerprint=$2',[batch,fingerprint])).rows[0];if(existing)return existing.id;
 const zip=new JSZip();let bytes=0;
 for(const value of values){const image=await couponImage(t.image,t.layout,value);bytes+=image.byteLength;if(bytes>128_000_000)throw Error('size');zip.file(value.code+'.jpg',image);}
 const archive=await zip.generateAsync({type:'nodebuffer',compression:'STORE'});const id=randomUUID();
 const filename=(b.distributor.normalize('NFKD').replace(/[^A-Za-z0-9]+/g,'_').slice(0,60)||'Scholarships')+'_'+codes.length+'.zip';
 await tx.query('INSERT INTO scholarship_coupon_package(id,batch_id,template_id,fingerprint,snapshot,archive,filename,created_by) VALUES($1,$2,$3,$4,$5::jsonb,$6,$7,$8)',[id,batch,t.id,fingerprint,JSON.stringify(snapshot),archive,filename,actor.trim()]);return id;
}
