import assert from "node:assert/strict";
import { test } from "node:test";
import { registerHooks } from "node:module";
import { readFileSync,existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

test("registration shows signer details before consent, gates camper data, and distinguishes paper from device in both languages",async()=>{
  const hooks=registerHooks({
    resolve(specifier,context,next){
      if(specifier.startsWith(".")&&!/\.[a-z]+$/i.test(specifier)) {
        for(const extension of [".ts",".tsx"]) {
          const candidate=new URL(specifier+extension,context.parentURL);
          if(existsSync(fileURLToPath(candidate)))return next(candidate.href,context);
        }
      }
      return next(specifier,context);
    },
    load(url,context,next){
      const stub=(source:string)=>({format:"module" as const,shortCircuit:true,source});
      if(url.endsWith("/registration-actions.ts"))return stub("export async function submitRegistration(){throw Error('Rendering must not submit');}");
      if(url.endsWith("/signed-form-files.tsx"))return stub("export const SignedFormPicker=()=>null;export const SignedFormUpload=()=>null;export async function uploadSignedForms(){throw Error('Rendering must not upload');}");
      if(url.endsWith(".ts")||url.endsWith(".tsx"))return stub(ts.transpileModule(readFileSync(fileURLToPath(url),"utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX}}).outputText);
      return next(url,context);
    },
  });
  try {
    const {RegistrationForm}=await import("../app/[locale]/registration-form.tsx");
    const {CamperInsuranceFields}=await import("../app/[locale]/camper-insurance-fields.tsx");
    for(const locale of ['en','es'] as const){
      const fields=renderToStaticMarkup(createElement(CamperInsuranceFields,{locale}));
      for(const name of ['governmentId','nationality'])assert.match(fields,new RegExp('<input(?=[^>]*name="'+name+'")(?=[^>]*required)(?=[^>]*value="")[^>]*>'));
      assert.ok(fields.includes(locale==='en'?'Government ID or Passport Number':'Cédula o número de pasaporte'));
      assert.ok(fields.includes(locale==='en'?'Nationality':'Nacionalidad'));
    }
    for(const locale of ["en","es"] as const)for(const channel of ["online","desk","paper"] as const) {
      const html=renderToStaticMarkup(createElement(RegistrationForm,{locale,channel,id:"fictional",weeks:[]}));
      assert.match(html,/name="signer"/);assert.match(html,/name="signerRole"/);
      const checkbox=html.match(/<input[^>]*name="authorization"[^>]*>/)?.[0]??"";
      assert.match(checkbox,/required/);assert.doesNotMatch(checkbox,/checked/);
      assert.ok(html.indexOf('name="signer"')<html.indexOf('name="authorization"'));
      for(const hidden of ["first","last","birth","governmentId","nationality","food","recorder","helperRole","paperRoute"])assert.ok(!html.includes('name="'+hidden+'"'),channel+": gated "+hidden);
      assert.equal(html.includes('name="authorizedOn"'),channel==="paper");
      if(locale==="en") {
        assert.ok(html.includes(channel==="paper"?"Who signed the authorization":"Who is giving permission"));
        assert.ok(html.includes(channel==="paper"?"I confirm that the paper form":"I authorize Palabra de Vida"));
      } else {
        assert.ok(html.includes(channel==="paper"?"Quién firmó la autorización":"Quién da permiso"));
        assert.ok(html.includes(channel==="paper"?"Confirmo que el formulario en papel":"Autorizo a Palabra de Vida"));
      }
    }
  } finally {hooks.deregister();}
});
