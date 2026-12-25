import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {analyze,liveReputation,report,searchConsole,reputation} from './site-monitor.mjs';
const requestId='f'.repeat(64),businessId='12345678-1234-1234-1234-123456789012',site='https://clinica.example';
const plan={site,requestId,approved:true,consent:true};
const paid={...plan,businessId,period:'2026-10',googleReadApproved:true};
const read=async table=>({businesses:{website:site},customer_accounts:{user_id:businessId},google_business_connections:{}})[table];
const run=async()=>Buffer.from('%PDF-1.7'+' '.repeat(1300)+'%%EOF');
const integration={skip:!process.env.RCIA_ROOT};
async function setup(state){
 const {processRequest}=await import(pathToFileURL(resolve(process.env.RCIA_ROOT,'scripts/seo-hermes.mjs')).href);
 const initial={site,origin:'radar-home',tier:'manual-review',profile:'seo-intel',state};
 const root={fields:Object.fromEntries(Object.entries(initial).map(([k,stringValue])=>[k,{stringValue}]))};
 root.fields.review_required={booleanValue:true};
 const db=new Map([['/seo_requests/'+requestId,root]]);
 const api=async(path,method='GET',body)=>{
   assert.match(path,/^\/seo_requests[/?]/);
   if(method==='POST'){
     const key='/seo_requests/'+path.split('=')[1];assert.ok(!db.has(key),'duplicado');db.set(key,body);return body;
   }
   const doc=db.get(path.split('?')[0]);
   if(method==='PATCH')Object.assign(doc.fields,body.fields);
   return structuredClone(doc);
 };
 return {processRequest,firestoreApi:api,hermes:async domain=>{assert.equal(domain,site);return run()}};
}
test('consentimento e escopo antes de qualquer consulta',async()=>{
 for(const bad of [{consent:false},{approved:false},{site:'https://abc.local'},{site:'https://127.0.0.1'},{site:site+'/admin'}])
   await assert.rejects(analyze({...plan,...bad},{}),/Aprovação/);
});
test('reputação só com cobertura completa',async()=>{
 const get=async()=>({totalReviewCount:1,averageRating:2,reviews:[{reviewId:'a',starRating:'TWO',createTime:new Date().toISOString(),comment:'private'}]});
 const stats=await liveReputation({google_account_id:'accounts/1',google_location_id:'locations/2'},get,async()=>({access_token:'test'}));
 assert.equal(stats.attention,1);assert.equal(stats.recent,1);assert.ok(!JSON.stringify(stats).includes('private'));
 assert.throws(()=>reputation({reviews:[],totalReviewCount:1}),/incompleta/);
});
test('Search Console restringe a propriedade e o mês',async()=>{
 assert.equal(await searchConsole(site,'2024-02',null),null);
 const row=await searchConsole(site,'2024-02','fixture',async(url,headers,body)=>{
  assert.ok(url.includes(encodeURIComponent(site+'/')));assert.equal(body.endDate,'2024-02-29');
  return {rows:[{clicks:20,impressions:200,ctr:0.1,position:4}]};
 });assert.equal(row.clicks,20);
});
test('pedido do formulário, PDF e controle de repetição',integration,async()=>{
 const e=await setup('pending');
 const r=await analyze(plan,e,async()=>assert.fail());
 assert.match(report(r),/application\/pdf;base64/);
 await assert.rejects(analyze(plan,e),/assumido/);
});
test('assinatura por empresa e mês, nenhum texto Google persistido',integration,async()=>{
 const e=await setup('review');
 const args=[paid,e,read,async()=>({clicks:9,impressions:50,ctr:.18,position:4}),async()=>({private:'secret-123'})];
 const r=await analyze(...args);assert.match(report(r),/9 cliques/);assert.doesNotMatch(report(r),/secret-123/);
 await assert.rejects(analyze(...args),/duplicado/);
});
test('falha das fontes adicionais não inventa métricas',integration,async()=>{
 const fail=async()=>{throw Error('offline')};
 const r=await analyze(paid,await setup('review'),read,fail,fail);
 assert.equal(r.warnings.length,2);assert.match(report(r),/Sem dados confirmados/);
});
test('bloqueia domínio diferente e outro fluxo',integration,async()=>{
 const e=await setup('review');
 await assert.rejects(analyze(paid,e,async()=>({website:'https://outro.example'})),/divergente/);
 await assert.rejects(analyze({...paid,site:'https://outro.example'},e),/fora do Radar/);
});
test('GEO exige dez perguntas distintas e evidência no período',async()=>{
 const {geoEvidence}=await import('./site-monitor.mjs');
 const rows=Array.from({length:10},(_,i)=>({site,question:'pergunta '+i,model:'fixture',date:'2026-10-10',mentioned:i<4,evidence:'e'+i}));
 assert.equal(geoEvidence(rows,site,paid.period),4);
 assert.throws(()=>geoEvidence(rows,site,'2026-09'));
 rows[9]=rows[0];assert.throws(()=>geoEvidence(rows,site,paid.period));
});
