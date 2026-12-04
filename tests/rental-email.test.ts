import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFile,readdir} from 'node:fs/promises';
import {defaultRentalEmailSettings,emailLink,emailLogoUrl,invitationInquiryUrl,rentalInvitation,rentalEmailSettings,writeRentalEmailSettings} from '../lib/rental-email.ts';
import {rentalEmailHtml} from '../lib/rental-email-html.ts';
test('formatted invitation links use labels, preserve edits and escape pasted markup',()=>{
 for(const locale of ['en','es'] as const){
  const draft=rentalInvitation({locale,organization:'Fictional <Ministry> & Friends',name:'Sample recipient',email:'sample@example.test',catalog:'https://example.test/catalog?a=1&b=2',inquiry:'https://example.test/en/rentals/inquire'});
  const edited=draft.body+'\n\nStaff-added message\n<img src=x onerror=alert(1)>\njavascript:alert(1)';
  const html=rentalEmailHtml(edited,draft.links);
  assert.ok(html.includes('href="https://example.test/catalog?a=1&amp;b=2"'));
  assert.ok(html.includes('>'+ (locale==='en'?'View catalog':'Ver catálogo')+'</a>'));
  assert.ok(html.includes('>'+(locale==='en'?'Request a quote':'Solicitar una cotización')+'</a>'));
  assert.ok(html.includes('/'+locale+'/rentals/inquire"'));
  assert.ok(html.includes('Fictional &lt;Ministry&gt; &amp; Friends'));
  assert.ok(html.includes('Staff-added message<br>'));assert.ok(!html.includes('<img src=x'));assert.ok(!html.includes('href="javascript:'));
  assert.equal((html.match(/<a /g)??[]).length,2);
  assert.ok(!html.includes('>https://example.test/catalog'));
  assert.ok(draft.body.includes('https://example.test/catalog?a=1&b=2'));
 }
});
test('invitation templates personalize both languages, preserve links and reject unsafe links or headers',()=>{
 const details={organization:'Fictional ministry',name:'Sample recipient',email:'sample@example.test',catalog:'https://example.test/catalog?a=1&b=2',inquiry:'https://example.test/en/rentals/inquire'};
 const es=rentalInvitation({...details,locale:'es'}),en=rentalInvitation({...details,locale:'en'});
 assert.ok(es.body.startsWith('Hola Sample recipient,'));assert.ok(es.subject.includes('Fictional ministry'));assert.ok(es.body.includes('https://example.test/es/rentals/inquire'));assert.ok(es.body.includes(details.catalog));assert.ok(es.body.includes('no reserva fechas'));
 assert.ok(en.body.startsWith('Hello Sample recipient,'));assert.ok(en.body.includes('does not reserve dates'));assert.ok(en.body.includes('/en/rentals/inquire'));
 assert.equal(invitationInquiryUrl('https://external.example.test/custom-form?x=1','es'),'https://external.example.test/custom-form?x=1');
 for(const value of ['javascript:alert(1)','data:text/html,x','https://user:secret@example.test','http://example.test','https://example.test/\nwrong'])assert.equal(emailLink(value),false);
 assert.ok(emailLink('http://localhost:3000/en/rentals/inquire'));assert.ok(emailLink('http://127.0.0.1:3000/en/rentals/inquire'));assert.ok(emailLink('',true));
 assert.throws(()=>rentalInvitation({...details,locale:'en',name:'Sample\nBcc: unwanted@example.test'}));
 assert.throws(()=>rentalInvitation({...details,locale:'en',organization:''}));assert.throws(()=>rentalInvitation({...details,locale:'en',email:'bad'}));
});
test('all HTML email types share safe bilingual branding, with optional hosted logo and readable payment rows',()=>{
 for(const locale of ['en','es'] as const)for(const type of ['invitation','quote','receipt'] as const){
  const body=(locale==='en'?'Hello Sample,\n\nQuoted total: $1,000.00\nTotal balance remaining: $850.00':'Hola Sample,\n\nTotal cotizado: $1,000.00\nSaldo total pendiente: $850.00')+'\n\nEdited <script>alert(1)</script> & message';
  const html=rentalEmailHtml(body,null,{locale,type,logoUrl:'https://images.example.test/pdv.png?a=1&b=2'});
  assert.ok(html.includes('role="presentation"'));assert.ok(html.includes('bgcolor="#064d61"'));
  assert.ok(html.includes('src="https://images.example.test/pdv.png?a=1&amp;b=2"'));assert.ok(html.includes('alt="Palabra de Vida Panamá"'));
  assert.ok(html.includes(locale==='en'?'Camp rentals':'Alquileres de campamento'));
  assert.ok(html.includes('Edited &lt;script&gt;alert(1)&lt;/script&gt; &amp; message'));assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('$1,000.00'));assert.ok(html.includes('$850.00'));assert.ok(!html.includes('<a '));
  if(type!=='invitation')assert.ok(html.includes('background-color:#e7f0f2;font-weight:bold;'));
  assert.ok(!rentalEmailHtml(body,null,{locale,type,logoUrl:'javascript:alert(1)'}).includes('<img'));
 }
 assert.ok(emailLogoUrl(''));assert.ok(emailLogoUrl('https://images.example.test/logo.png'));
 for(const url of ['http://images.example.test/logo.png','https://user:secret@example.test/logo.png','https://localhost/logo.png','https://127.0.0.1/logo.png','https://192.168.1.1/logo.png','data:image/png;base64,abc','javascript:alert(1)'])assert.equal(emailLogoUrl(url),false);
 const voidText='This receipt has been voided. The amounts below describe the original transaction only.';
 assert.ok(rentalEmailHtml(voidText,null,{locale:'en',type:'receipt'}).includes('color:#8a241c;font-weight:bold;'));
});

test('link settings persist with revision checks and history without creating customers or inquiries',async()=>{
 const db=new PGlite();try{
  for(const file of(await readdir('db')).filter(n=>/^\d{3}-.+\.sql$/.test(n)).sort())await db.exec(await readFile('db/'+file,'utf8'));
  assert.deepEqual(await rentalEmailSettings(db),defaultRentalEmailSettings);
  const f=new FormData();for(const[k,v]of Object.entries({revision:'0',actor:'Fictional leader',catalog:'https://example.test/catalog',inquiry:'https://example.test/es/rentals/inquire'}))f.set(k,v);
  assert.equal((await db.transaction(tx=>writeRentalEmailSettings(tx,f))).status,'saved');assert.equal((await rentalEmailSettings(db)).revision,1);
  assert.equal((await db.transaction(tx=>writeRentalEmailSettings(tx,f))).status,'stale');
  f.set('revision','1');f.set('inquiry','');assert.equal((await db.transaction(tx=>writeRentalEmailSettings(tx,f))).status,'saved');assert.equal((await rentalEmailSettings(db)).inquiry_url,'');
  f.set('revision','2');f.set('catalog','javascript:alert(1)');assert.equal((await db.transaction(tx=>writeRentalEmailSettings(tx,f))).status,'invalid');assert.equal((await rentalEmailSettings(db)).revision,2);
  assert.equal((await db.query('SELECT * FROM rental_email_settings_history')).rows.length,2);
  f.set('revision','2');f.set('catalog','https://example.test/catalog');f.set('logo','https://images.example.test/pdv.png');
  assert.equal((await db.transaction(tx=>writeRentalEmailSettings(tx,f))).status,'saved');assert.equal((await rentalEmailSettings(db)).logo_url,'https://images.example.test/pdv.png');
  assert.equal((await db.query<{logo_url:string}>('SELECT logo_url FROM rental_email_settings_history ORDER BY id DESC LIMIT 1')).rows[0].logo_url,'https://images.example.test/pdv.png');
  f.set('revision','3');f.set('logo','http://localhost/logo.png');assert.equal((await db.transaction(tx=>writeRentalEmailSettings(tx,f))).status,'invalid');
  assert.equal((await rentalEmailSettings(db)).revision,3);
  f.delete('logo');assert.equal((await db.transaction(tx=>writeRentalEmailSettings(tx,f))).status,'saved');assert.equal((await rentalEmailSettings(db)).logo_url,'https://images.example.test/pdv.png');
  assert.equal((await db.query('SELECT * FROM rental_customer')).rows.length,0);assert.equal((await db.query('SELECT * FROM rental_inquiry')).rows.length,0);
 }finally{await db.close();}
});
