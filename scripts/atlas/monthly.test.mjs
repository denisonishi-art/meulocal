import test from 'node:test';
import assert from 'node:assert/strict';
import {monthly,titles} from './monthly.mjs';
import {atlas} from './atlas.mjs';
function demo(period='2026-12'){
 const ctx={client:'qa',period,site:'https://demo.example'};
 const page={path:'/',sha:'0'.repeat(64),code:200,title:true,h1:true,canonical:true,description:true,gtm:false,wa:true,phone:false};
 const urls=['https://demo.example','https://sub.demo.example','https://x.example','https://x.example/a','https://y.example'];
 return {...ctx,approved:true,audit:{...ctx,pages:[page],sitemap:404,date:period+'-20',routes:['example.org']},
 editorial:{...ctx,name:'Teste',geo:'A',technical:'B',commercial:'C',actions:['D']},
 sample:{...ctx,rows:Array.from({length:10},(_,i)=>({query:'consulta '+i,urls}))}};
}
function source(rows){return {...demo().sample,rows,authorized:true,aggregated:true}}
test('seis pilares na ordem e sem resultados inventados',()=>{
 const html=monthly(demo());
 assert.deepEqual([...html.matchAll(/<h2>(.*?)<\/h2>/g)].map(m=>m[1]),titles);
 assert.equal(html.match(/O que você recebe/g).length,6);
 for(const t of ['Sem medição','Sem Google Ads','GA4 indisponível','Search Console indisponível'])assert.ok(html.includes(t));
});
test('domínio próprio não compete e dois links valem uma presença',()=>{
 assert.deepEqual(atlas(demo()).references,[['x.example',10],['y.example',10]]);
});
test('mesma amostra mês anterior, inclusive virada do ano',()=>{
 const a=demo('2027-01'),b=demo();
 assert.match(monthly(a,{previous:b}),/Variação em buscas com presença: 0/);
 b.sample.rows[0].query='outro';assert.match(monthly(a,{previous:b}),/Amostras diferentes/);
 assert.throws(()=>monthly(a,{previous:demo('2026-11')}));
});
test('isola escopo e rejeita amostras defeituosas',()=>{
 for(const patch of [{date:'2026-12-32'},{client:'x'},{pages:[]},{site:'https://other.example'},{sitemap:null}]){
  const d=demo();Object.assign(d.audit,patch);assert.throws(()=>monthly(d));
 }
});
test('saída sem scripts, term e consulta com contato direto bloqueados',()=>{
 const d=demo();d.editorial.name='<script>bad()</script>';
 assert.doesNotMatch(monthly(d),/<script>/);
 for(const s of ['email@demo.example','(11) 99999-9999']){
 d.sample.rows[0].query=s;assert.throws(()=>monthly(d));
 }
});
test('sem agenda: CPC conhecido, CPA desconhecido e sem corte',()=>{
 const d=demo();d.ads={...source([{term:'produto',cost:1200,clicks:4}]),unit:'BRL_centavos',attribution:'search_term'};
 const r=atlas(d).ads.bySpend[0];assert.equal(r.cpc,300);assert.equal(r.cpa,null);assert.equal(r.decision,'Aguardar');
 assert.match(monthly(d),/Sem atribuição/);
});
test('dez maiores por cliques, GA4 e mídia separados',()=>{
 const d=demo();d.gsc=source(Array.from({length:12},(_,i)=>({query:'organic '+i,clicks:i,impressions:100,position:5})));
 d.ga4=source([{channel:'Direct',sessions:23,contactEvents:4}]);
 const html=monthly(d);assert.match(html,/organic 11/);assert.doesNotMatch(html,/organic 0</);assert.match(html,/Direct/);
});
test('GEO exige dez evidências no período e no site',()=>{
 const d=demo();d.geo=d.sample.rows.map(({query},i)=>({site:d.site,date:'2026-12-01',question:query,model:'fake',mentioned:i===0,evidence:'QA'}));
 assert.match(monthly(d),/1\/10</);d.geo[0].site='https://other.example';assert.throws(()=>monthly(d));
});
test('comparação técnica somente com os mesmos caminhos',()=>{
 const old=demo('2026-11'),d=demo();old.audit.pages[0].title=false;
 assert.match(monthly(d,{previous:old}),/Páginas com título<\/td><td>0<\/td><td>1<\/td><td>1/);
 old.audit.pages[0].path='/outra';assert.doesNotMatch(monthly(d,{previous:old}),/Mesmos endereços/);
});
test('fluxo mensal simulado desde o pedido até a revisão de seis pilares',{skip:!process.env.RCIA_ROOT},async()=>{
 const {analyze}=await import('../site-monitor.mjs');
 const {fromMonitor}=await import('./monthly.mjs');
 const {pathToFileURL}=await import('node:url');
 const {resolve}=await import('node:path');
 const {processRequest}=await import(pathToFileURL(resolve(process.env.RCIA_ROOT,'scripts/seo-hermes.mjs')).href);
 const plan=demo('2025-11'),id='f'.repeat(64),businessId='12345678-1234-1234-1234-123456789012';
 for(const item of [plan,plan.audit,plan.sample,plan.editorial])item.client=businessId;
 const root={fields:{review_required:{booleanValue:true}}};
 for(const [k,stringValue] of Object.entries({site:plan.site,profile:'seo-intel',origin:'radar-home',tier:'manual-review',state:'review'}))root.fields[k]={stringValue};
 const db=new Map([['/seo_requests/'+id,root]]);
 const api=async(path,method,body)=>{
  if(method==='POST'){
   const k='/seo_requests/'+path.split('=')[1];assert.ok(!db.has(k));db.set(k,body);return body;
  }
  const doc=db.get(path.split('?')[0]);
  if(method==='PATCH')Object.assign(doc.fields,body.fields);
  return structuredClone(doc);
 };
 const engine={firestoreApi:api,processRequest,hermes:async()=>Buffer.from('%PDF-1.7'+' '.repeat(1300)+'%%EOF')};
 const read=async table=>({businesses:{website:plan.site},customer_accounts:{user_id:businessId}})[table];
 const args=[{...plan,requestId:id,businessId,consent:true},engine,read,async()=>null];
 const result=await analyze(...args);
 assert.match(fromMonitor(plan,result),/PDF conferido/);
 for(const patch of [{pdf:Buffer.from('x')},{businessId:'outro'},{period:'2025-10'},{geo:9}])
   assert.throws(()=>fromMonitor(plan,{...result,...patch}));
 await assert.rejects(analyze(...args));
});
test('reputação na primeira seção com fonte e data, sem nota presumida',()=>{
 const p=demo();
 assert.match(monthly(p),/Sem fonte pública confirmada/);
 p.reputation={site:p.site,client:p.client,period:p.period,verifiedUnit:true,date:'2026-12-25',
  source:'Diretório',unit:{name:'Unidade A',url:'https://dir.example/a',rating:4.8,count:24},peers:[],themes:'<acolhimento>'};
 const html=monthly(p);
 assert.match(html.split('id="s2"')[0],/Reputação local.*Diretório.*25\/12\/2026.*4,8.*24.*&lt;acolhimento&gt;/s);
 for(const patch of [{date:'2026-11-25'},{client:'other'},{verifiedUnit:false},{peers:[p.reputation.unit]},
  {unit:{...p.reputation.unit,url:'javascript:void(0)'}},{unit:{...p.reputation.unit,rating:6}}])
  assert.throws(()=>monthly({...p,reputation:{...p.reputation,...patch}}));
});

import {searchAI} from './search-ai.mjs';
test('GSC separado, somente com acesso, sem posição nem parâmetros de usuários',async()=>{
 const p=demo();const calls=[];
 const api=async(url,h,b)=>{calls.push(b);return {rows:[{keys:[p.site+'/'],clicks:2,impressions:4,position:1}]}};
 assert.equal(await searchAI(p.site,p.period,null,api),null);
 const result=await searchAI(p.site,p.period,'qa',api);
 assert.deepEqual(calls.map(x=>x.scope),['generativeAi','overall','generativeAi']);
 assert.equal(calls[0].endDate,'2026-12-31');
 assert.deepEqual(result.pages,[{path:'/',clicks:2,impressions:4}]);
});
function enhanced(period){
 const p=demo(period),ctx={site:p.site,client:p.client,period};
 p.generative={...ctx,authorized:true,aggregated:true,ai:{clicks:2,impressions:4},overall:{clicks:5,impressions:10},pages:[]};
 p.evidence={...ctx,pages:[{...p.audit.pages[0],jsonld:1,bad:0,micro:false,registration:false}],
 answers:[{path:'/',question:'Onde?',status:'direct',finding:'Recepção'}],
 lab:[{date:period+'-23',path:'/',version:'13',method:'simulate',profile:'a',lcp:1400,tbt:0,cls:0,performance:90,seo:92,accessibility:80}]};
 return p;
}
test('comparação somente com mesmas condições',()=>{
 const p=enhanced('2026-12'),previous=enhanced('2026-11');
 previous.generative.ai.clicks=1;
 const html=monthly(p,{previous});
 assert.match(html,/Cliques em IA<\/td><td>1<\/td><td>2<\/td><td>1/);
 assert.match(html,/LCP \(ms\) \//);
 assert.match(html,/Respostas diretas/);
 previous.evidence.lab[0].profile='b';previous.evidence.answers[0].question='Quando?';
 assert.doesNotMatch(monthly(p,{previous}),/LCP \(ms\) \/|Respostas diretas/);
});
test('recusa contexto divergente, dados sem aprovação e HTML trocado',()=>{
 for(const change of [p=>p.evidence.client='other',p=>p.generative.authorized=false,p=>p.evidence.pages[0].sha='abc',p=>p.evidence.lab[0].cls=null]){
  const p=enhanced('2026-12');change(p);assert.throws(()=>monthly(p));
 }
});
