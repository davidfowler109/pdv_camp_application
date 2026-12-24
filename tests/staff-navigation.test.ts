import test from 'node:test';
import assert from 'node:assert/strict';
import {staffNavigation} from '../lib/staff-navigation.ts';
import type {Role} from '../lib/session.ts';
import {registerHooks} from 'node:module';
import {existsSync,readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import ts from 'typescript';
import {renderToStaticMarkup} from 'react-dom/server';

test('grouping preserves the exact existing role visibility in both languages',()=>{
  const allowed:Record<Role,string[]>={
    leadership:['overview','registrations','scholarships','check-in','departure','health','rental-meals','week','housing','staff','facilities','church-visits','events','rentals','audit','retention'],
    registration:['overview','registrations','scholarships','check-in','departure','week','housing','facilities'],
    kitchen:['rental-meals','health'], health:['health'], guide:[],
  };
  for(const locale of ['en','es'] as const)for(const role of ['leadership','registration','kitchen','health','guide'] as const){
    const groups=staffNavigation(locale,role,42),items=groups.flatMap(g=>g.items);
    assert.deepEqual(items.map(i=>i.key).sort(),[...allowed[role]].sort(),locale+'/'+role);
    assert.equal(items.length,new Set(items.map(i=>i.key)).size);
    assert.ok(groups.every(g=>g.items.length>0));
    assert.ok(items.every(i=>i.href.startsWith('/'+locale)));
  }
  assert.deepEqual(staffNavigation('en',null),[]);
});

test('camper workflow remains adjacent, administration is last, and kitchen starts with meals',()=>{
  const groups=staffNavigation('en','leadership');
  assert.deepEqual(groups.map(g=>g.label),['Camp operations','Camp setup','Other activities','Administration']);
  const operations=groups[0].items.map(i=>i.key);
  assert.equal(operations[0],'overview');
  assert.deepEqual(operations.slice(1,5),['registrations','scholarships','check-in','departure']);
  assert.deepEqual(groups[3].items.map(i=>i.key),['audit','retention']);
  assert.deepEqual(staffNavigation('es','kitchen')[0].items.map(i=>i.label),['Plan de comidas','Alergias alimentarias']);
});

test('navigation preserves week context only on the existing week-specific destinations',()=>{
  const links=Object.fromEntries(staffNavigation('en','leadership',42).flatMap(g=>g.items.map(i=>[i.key,i.href])));
  for(const key of ['scholarships','check-in','departure','health','week','housing','staff'])assert.ok(links[key].endsWith('?week=42'),key);
  for(const key of ['overview','registrations','rental-meals','facilities','church-visits','events','rentals','audit','retention'])assert.ok(!links[key].includes('?'),key);
  assert.ok(staffNavigation('es','registration').flatMap(g=>g.items).every(i=>!i.href.includes('?')));
  assert.equal(links.week,'/en?week=42');
});

test('rendered navigation labels its groups and marks only the active permitted page',async()=>{
  const state=globalThis as unknown as {navTestRole:Role|null};
  const hook=registerHooks({
    resolve(s,c,next){
      if(s.startsWith('.')&&!/\.[a-z]+$/i.test(s))return next(s+(existsSync(new URL(s+'.tsx',c.parentURL))?'.tsx':'.ts'),c);
      return next(s,c);
    },
    load(url,c,next){
      if(url.endsWith('/lib/session.ts'))return {format:'module',shortCircuit:true,source:'export async function currentRole(){return globalThis.navTestRole;}'};
      if(url.endsWith('/app-link.tsx'))return {format:'module',shortCircuit:true,source:'import React from "react"; export default function Link(p){return React.createElement("a",p,p.children)}'};
      if(url.endsWith('.tsx'))return {format:'module',shortCircuit:true,source:ts.transpileModule(readFileSync(fileURLToPath(url),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText};
      return next(url,c);
    }
  });
  try{
    const {StaffNav}=await import('../app/[locale]/staff-nav.tsx');
    for(const locale of ['en','es'] as const)for(const role of ['leadership','registration','kitchen','health'] as const){
      state.navTestRole=role;
      const active=role==='kitchen'||role==='health'?'health':'week';
      const html=renderToStaticMarkup(await StaffNav({locale,active,week:42}));
      assert.equal((html.match(/<a[^>]+aria-current="page"/g)||[]).length,1);
      assert.equal((html.match(/<li aria-current="page"/g)||[]).length,1);
      assert.match(html,locale==='es'?/Ubicación actual/:/Breadcrumb/);
      assert.doesNotMatch(html,/staff-nav-section-current|<details/);
      assert.equal((html.match(/staff-nav-group-toggle/g)||[]).length,staffNavigation(locale,role).filter(g=>g.id!=='operations').length);
      if(role==='leadership'||role==='registration')assert.match(html,/data-active="true"/);
      assert.equal((html.match(/role="group"/g)||[]).length,staffNavigation(locale,role).length);
      assert.match(html,locale==='es'?/Navegación del personal/:/Staff navigation/);
      assert.match(html,/aria-expanded="false"/);
      assert.doesNotMatch(html,/<details[^>]*\sopen(?:=|\s|>)/);
      if(process.env.PDV_NAV_QA){
        mkdirSync(process.env.PDV_NAV_QA,{recursive:true});
        writeFileSync(path.join(process.env.PDV_NAV_QA,locale+'-'+role+'.html'),`<!doctype html><html lang="${locale}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${readFileSync('app/style.css','utf8')}</style><body><main>${html}<h1>${locale==='es'?'Inscripciones':'Registrations'}</h1></main></body></html>`);
      }
    }
    for(const role of [null,'guide'] as const){state.navTestRole=role;assert.equal(await StaffNav({locale:'en',active:'registrations'}),null);}
  }finally{hook.deregister();}
});
