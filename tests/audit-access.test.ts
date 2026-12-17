import test from "node:test";
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {readFileSync, existsSync} from "node:fs";
import {fileURLToPath} from "node:url";
import ts from "typescript";
import {renderToStaticMarkup} from "react-dom/server";

test("Change history checks leadership before querying records and renders both languages safely", async()=>{
  const state=globalThis as unknown as {auditTestRole:string|null; auditTestQueries:number};
  state.auditTestRole=null;state.auditTestQueries=0;
  const hook=registerHooks({
    resolve(s,c,next){
      if(s==='next/navigation')return {url:'pdv:audit-navigation',shortCircuit:true};
      if(s.startsWith('.')&&!/\.[a-z]+$/i.test(s)) {
        const target=new URL(s+'.tsx',c.parentURL);
        return next(s+(existsSync(target)?'.tsx':'.ts'),c);
      }
      return next(s,c);
    },
    load(url,c,next){
      if(url==='pdv:audit-navigation')return {format:'module',shortCircuit:true,source:'export function redirect(path){throw Error("REDIRECT:"+path)} export function notFound(){throw Error("NOT_FOUND")};'};
      if(url.endsWith('/lib/session.ts'))return {format:'module',shortCircuit:true,source:'export async function currentRole(){return globalThis.auditTestRole;}'};
      if(url.endsWith('/lib/database.ts'))return {format:'module',shortCircuit:true,source:'export async function getDatabase(){return {query:async(sql)=>{globalThis.auditTestQueries++; if(!sql.includes("LIMIT 100"))throw Error("Unbounded query");return {rows:[{id:"1",occurred_at:"2026-12-17T12:00:00Z",actor_kind:"staff",display_name:"<script>Reviewer</script>",tenant_id:"tenant",object_id:"object",staff_role:"leadership",table_name:"registration",record_id:"123",operation:"UPDATE"}]}}}};'};
      if(url.endsWith('/staff-nav.tsx'))return {format:'module',shortCircuit:true,source:'export function StaffNav(){return null;}'};
      if(url.endsWith('.tsx'))return {format:'module',shortCircuit:true,source:ts.transpileModule(readFileSync(fileURLToPath(url),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText};
      return next(url,c);
    }
  });
  try{
    const {default:page}=await import('../app/[locale]/audit/page.tsx');
    for(const role of [null,'registration','health','kitchen','guide']){
      state.auditTestRole=role;await assert.rejects(page({params:Promise.resolve({locale:'en'})}),/REDIRECT:\/en/);
    }
    assert.equal(state.auditTestQueries,0);
    state.auditTestRole='leadership';
    for(const locale of ['en','es']){
      const html=renderToStaticMarkup(await page({params:Promise.resolve({locale})}));
      assert.match(html,locale==='en'?/Change history/:/Historial de cambios/);
      assert.match(html,/&lt;script&gt;Reviewer/);assert.doesNotMatch(html,/<script>/);
      assert.match(html,/registration \/ 123/);
    }
    assert.equal(state.auditTestQueries,2);
  }finally{hook.deregister();}
});
