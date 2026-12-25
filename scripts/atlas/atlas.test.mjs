import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {atlas,coordinate} from './atlas.mjs';
const ctx={client:'qa',site:'https://demo.example',period:'2026-11'};
const base={...ctx,approved:true};
const source=rows=>({...ctx,authorized:true,aggregated:true,rows});
const row={term:'termo',cost:90000,clicks:20,qualified:10,attended:9,limit:12000,cap:60000,
  intent:'relevant',verified:true,mature:true,sufficient:true,capacity:true,campaignBudgetLoss:true};
const ads=rows=>({...base,ads:{...source(rows),unit:'BRL_centavos',attribution:'search_term'}});
const decision=over=>atlas(ads([{...row,...over}])).ads.bySpend[0].decision;
for(const [input,expected] of [
  [{},'Testar aumento'],[{capacity:false},'Manter'],[{mature:false},'Aguardar'],
  [{sufficient:false},'Aguardar'],[{repeated:true,limit:9000},'Reduzir'],[{limit:9000},'Revisar'],
  [{attended:0},'Avaliar pausa'],[{intent:'irrelevant',qualified:0,attended:0},'Avaliar negativa'],
  [{verified:false},'Aguardar'],[{intent:'irrelevant'},'Revisar']
])test(expected+' '+JSON.stringify(input),()=>assert.equal(decision(input),expected));
test('sem perda de exceções fora dos dez maiores gastos',()=>{
 const rows=Array.from({length:11},(_,i)=>({...row,term:String(i)}));
 rows.push({...row,term:'outro',cost:1,attended:0});
 const r=atlas(ads(rows));assert.equal(r.ads.bySpend.length,10);
 assert.equal(r.ads.exceptions[0].cpa,null);assert.equal(r.ads.bySpend[0].cpc,4500);
});
test('recusa dados misturados e sem aprovação',()=>{
 for(const bad of [{client:'outra'},{site:'https://outra.example'},{period:'2026-10'},{authorized:false},{aggregated:false},{unit:'USD'},{attribution:'channel'}]){
   const p=ads([row]);Object.assign(p.ads,bad);assert.throws(()=>atlas(p));
 }
 assert.throws(()=>atlas(ads([row,row])));assert.throws(()=>decision({cost:-1}));
 assert.throws(()=>atlas({...ads([row]),approved:false}));
});
test('orgânico e eventos separados de consultas realizadas',()=>{
 const r=atlas({...base,gsc:source([{query:'x',clicks:2,impressions:50,position:4}]),
 ga4:source([{channel:'organic',sessions:40,contactEvents:5}])});
 assert.equal(r.organic[0].ctr,4);assert.equal(r.ads,null);assert.equal(r.ga4[0].attended,undefined);
});
test('amostra por domínio, sem ranking ou mídia inventados',()=>{
 const urls=['https://demo.example.fake.com','https://a.com','https://a.com/b','https://b.com','https://c.com'];
 const p={...base,sample:source(Array.from({length:10},(_,i)=>({query:String(i),urls})))};
 const r=coordinate(p);assert.equal(r.analysis.public.filter(x=>x.found).length,0);
 assert.equal(r.analysis.references[1][1],10);assert.equal(r.analysis.ads,null);assert.equal(r.stage,'atlas-only');
});
test('vínculo e integridade do recibo Hermes',()=>{
 const p=ads([row]),pdf=Buffer.from('%PDF-1.7'+' '.repeat(1300)+'%%EOF');
 const h={...ctx,pdf,state:'review',pdf_sha256:createHash('sha256').update(pdf).digest('hex')};
 const r=coordinate(p,h);assert.equal(r.stage,'review');assert.equal(r.send,false);
 for(const bad of [{pdf_sha256:'x'},{state:'pending'},{client:'x'},{period:'2025-12'}])assert.throws(()=>coordinate(p,{...h,...bad}));
});
