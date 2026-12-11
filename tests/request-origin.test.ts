import test from 'node:test';
import assert from 'node:assert/strict';
import {hasApprovedOrigin} from '../lib/request-origin.ts';
const internal='http://0.0.0.0:8080/api/scholarship-coupons';
const publicOrigin='https://camp.example.test';
const req=(origin?:string,more:Record<string,string>={})=>new Request(internal,{headers:{...(origin?{origin}:{}),...more}});
test('public coupon origin works behind a proxy without trusting caller-supplied host headers',()=>{
 assert.equal(hasApprovedOrigin(req(publicOrigin),publicOrigin),true);
 assert.equal(hasApprovedOrigin(req('https://old.example.test'),publicOrigin+',https://old.example.test'),true);
 for(const origin of [undefined,'null','not a URL','https://evil.example.test','http://camp.example.test','https://camp.example.test:444','https://camp.example.test/path','https://camp.example.test?x=1']) assert.equal(hasApprovedOrigin(req(origin),publicOrigin),false);
 assert.equal(hasApprovedOrigin(req('https://evil.example.test',{'host':'evil.example.test','x-forwarded-host':'evil.example.test','x-forwarded-proto':'https'}),publicOrigin),false);
 for(const config of ['',publicOrigin+',bad','http://camp.example.test',publicOrigin+'/path']) assert.equal(hasApprovedOrigin(req(publicOrigin),config),false);
});
test('unconfigured local requests must match scheme, host and port exactly',()=>{
 const local=new Request('http://localhost:3000/api/scholarship-coupons',{headers:{origin:'http://localhost:3000'}});
 assert.equal(hasApprovedOrigin(local),true);
 assert.equal(hasApprovedOrigin(new Request(local.url,{headers:{origin:'https://localhost:3000'}})),false);
 assert.equal(hasApprovedOrigin(new Request(local.url,{headers:{origin:'http://localhost:3001'}})),false);
 assert.equal(hasApprovedOrigin(req(publicOrigin)),false);
});

test('fictional demo accepts loopback aliases only with matching protocol, port and actual Host',()=>{
 const local=(origin='http://localhost:3000',host='localhost:3000',url='http://127.0.0.1:3000/api/yappy')=>new Request(url,{headers:{origin,host,'x-forwarded-host':'localhost:3000'}});
 assert.equal(hasApprovedOrigin(local(),undefined,true),true);
 assert.equal(hasApprovedOrigin(local('http://127.0.0.1:3000','127.0.0.1:3000','http://localhost:3000/api/yappy'),undefined,true),true);
 assert.equal(hasApprovedOrigin(local(),undefined,false),false);
 for(const r of [local('http://localhost:3001','localhost:3001'),local('https://localhost:3000'),local('https://evil.example.test','evil.example.test'),local('http://localhost:3000','evil.example.test'),local('http://localhost:3000','localhost:3000','http://0.0.0.0:3000/api/yappy')])assert.equal(hasApprovedOrigin(r,undefined,true),false);
 assert.equal(hasApprovedOrigin(local(),publicOrigin,true),false);
 assert.equal(hasApprovedOrigin(local(),'',true),false);
});
