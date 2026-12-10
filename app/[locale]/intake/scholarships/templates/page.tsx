import {requireReview,ReviewFrame} from '../../review-frame';
import {getDatabase} from '../../../../../lib/database';
import {couponCopy} from '../../../../../lib/coupon-copy';
import {couponTemplateColumns,type CouponTemplate} from '../../../../../lib/scholarship-coupons';
import {CouponTemplateEditor} from './editor';
export default async function Page({params}:{params:Promise<{locale:string}>}){
 const{locale,role}=await requireReview((await params).locale);const t=couponCopy[locale],db=await getDatabase();
 const templates=(await db.query<CouponTemplate>('SELECT '+couponTemplateColumns+' FROM scholarship_coupon_template ORDER BY created_at DESC,id')).rows;
 return <ReviewFrame locale={locale} title={t.templates} section="intake/scholarships" backLink={{href:'/'+locale+'/intake/scholarships',label:t.back}}><CouponTemplateEditor locale={locale} templates={templates} editable={role==='leadership'}/></ReviewFrame>;
}
