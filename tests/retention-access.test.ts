import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFileSync,existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import ts from 'typescript';
import {renderToStaticMarkup} from 'react-dom/server';

test('retention page denies other roles before database access, validates dates and renders aggregate bilingual previews',async()=>{
  const state=globalThis as unknown as {retentionTestRole:string|null;retentionTestQueries:number};
  state.retentionTestRole=null;state.retentionTestQueries=0;
  const hook=registerHooks({
    resolve(s,c,next){
      if(s==='next/navigation')return {url:'pdv:retention-navigation',shortCircuit:true};
      if(s.startsWith('.')&&!/\.[a-z]+$/i.test(s))return next(s+(existsSync(new URL(s+'.tsx',c.parentURL))?'.tsx':'.ts'),c);
      return next(s,c);
    },
    load(url,c,next){
      if(url==='pdv:retention-navigation')return {format:'module',shortCircuit:true,source:'export function redirect(p){throw Error("REDIRECT:"+p)} export function notFound(){throw Error("NOT_FOUND")}'};
      if(url.endsWith('/lib/session.ts'))return {format:'module',shortCircuit:true,source:'export async function currentRole(){return globalThis.retentionTestRole;}'};
      if(url.endsWith('/lib/database.ts'))return {format:'module',shortCircuit:true,source:`export async function getDatabase(){return {query:async(sql,values)=>{
        globalThis.retentionTestQueries++;
        if(!sql.trim().startsWith('WITH')&&!sql.trim().startsWith('SELECT'))throw Error('Mutation attempted');
        return {rows:sql.includes('WITH candidates')?[{week_id:1,name:'Fictional <script>week</script>',ends_on:'2024-11-30',reduce_on:'2026-02-28',anonymize_on:'2026-11-30',registrations:12,reduce_candidates:0,anonymize_candidates:12,signed_forms_due:2,insurance_due:5,unresolved_arrivals:1,payment_dependencies:3},{week_id:2,name:'Fictional undated week',ends_on:null,reduce_on:null,anonymize_on:null,registrations:2,reduce_candidates:0,anonymize_candidates:0,signed_forms_due:0,insurance_due:0,unresolved_arrivals:0,payment_dependencies:0}]:[{category:'staffApplications',records:4},{category:'staffDocuments',records:2},{category:'camperPayments',records:3},{category:'auditHistory',records:30}]};
      }}};`};
      if(url.endsWith('/staff-nav.tsx'))return {format:'module',shortCircuit:true,source:'export function StaffNav(){return null}'};
      if(url.endsWith('/cleanup-panel.tsx'))return {format:'module',shortCircuit:true,source:'export function CamperCleanupPanel(){return null}'};
      if(url.endsWith('/app-form.tsx'))return {format:'module',shortCircuit:true,source:'import React from "react"; export function AppForm(props){return React.createElement("form",props,props.children)}'};
      if(url.endsWith('.tsx'))return {format:'module',shortCircuit:true,source:ts.transpileModule(readFileSync(fileURLToPath(url),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText};
      return next(url,c);
    }
  });
  try{
    const {default:page}=await import('../app/[locale]/retention/page.tsx');
    for(const role of [null,'registration','health','kitchen','guide']){
      state.retentionTestRole=role;
      await assert.rejects(page({params:Promise.resolve({locale:'en'}),searchParams:Promise.resolve({})}),/REDIRECT:\/en/);
    }
    assert.equal(state.retentionTestQueries,0);
    state.retentionTestRole='leadership';
    for(const locale of ['en','es']){
      const html=renderToStaticMarkup(await page({params:Promise.resolve({locale}),searchParams:Promise.resolve({asOf:'2026-12-18'})}));
      assert.match(html,locale==='en'?/Preview only/:/Solo vista previa/);
      assert.match(html,/&lt;script&gt;week/);assert.doesNotMatch(html,/<script>/);
      assert.match(html,/2026-12-18/);assert.match(html,/method="get"/);
      assert.doesNotMatch(html,/type="submit"[^>]*>Delete|PRIVATE_/);
      if(process.env.PDV_RETENTION_QA){
        mkdirSync(process.env.PDV_RETENTION_QA,{recursive:true});
        writeFileSync(path.join(process.env.PDV_RETENTION_QA,locale+'.html'),`<!doctype html><html lang="${locale}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${readFileSync('app/style.css','utf8')}</style><body>${html}</body></html>`);
      }
    }
    assert.equal(state.retentionTestQueries,6);
    const invalid=renderToStaticMarkup(await page({params:Promise.resolve({locale:'en'}),searchParams:Promise.resolve({asOf:'2026-02-30'})}));
    assert.match(invalid,/role="alert"/);assert.equal(state.retentionTestQueries,6);
  }finally{hook.deregister();}
});
