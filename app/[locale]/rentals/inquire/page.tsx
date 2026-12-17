import { publicFormsEnabled } from "../../../../lib/access-config";
import {notFound} from 'next/navigation';
import Link from '../../app-link';
import {isLocale} from '../../../../lib/copy';
import {inquiryText} from '../../../../lib/rental-inquiry-copy';
import {issueInquiryForm} from '../../../../lib/rental-inquiries';
import {PublicRegistrationHeader} from '../../public-registration-header';
import {InquiryForm} from '../inquiry-tools';
export const dynamic='force-dynamic';
export const metadata={robots:{index:false,follow:false},referrer:'no-referrer' as const};
export default async function RentalInquiryPage({params}:{params:Promise<{locale:string}>}){
 const {locale}=await params;if(!isLocale(locale))notFound();const t=(key:Parameters<typeof inquiryText>[1])=>inquiryText(locale,key),secret=process.env.PDV_SESSION_SECRET??'';
 return <div className="public-registration"><PublicRegistrationHeader><Link href={'/'+(locale==='en'?'es':'en')+'/rentals/inquire'}>{locale==='en'?'Español':'English'}</Link></PublicRegistrationHeader><main><h1>{t('title')}</h1><p className="notice">{t('notice')}</p><p>{t('requestOnly')}</p>{publicFormsEnabled()&&secret.length>=32?<InquiryForm locale={locale} ticket={issueInquiryForm(secret)}/>:<p role="alert">{t('expired')}</p>}</main></div>;
}
