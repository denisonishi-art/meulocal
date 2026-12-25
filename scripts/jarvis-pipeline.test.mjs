import test from 'node:test';
import assert from 'node:assert/strict';
import {pipeline} from '../lib/jarvis-pipeline.ts';
const row=(kind,day=10,prospect='a')=>({kind,prospect,clinic:prospect,source:'jarvis',occurred_at:'2026-12-'+day+'T12:00:00Z',next_at:'2027-01-11'});
test('histórico ordenado, último contato distinto da última atividade',()=>{
 const [r]=pipeline([row('review',14),row('sent'),row('accepted',13)]);
 assert.equal(r.contact.kind,'accepted');assert.ok(r.answered&&r.needs&&r.sent);assert.equal(r.history.length,3);
});
test('recusa ou descadastro impede ação mesmo após atividade posterior',()=>{
 for(const kind of ['refused','optout']){
  const [r]=pipeline([row('sent',14),row(kind)]);assert.ok(r.blocked);assert.equal(r.kind,kind);assert.equal(r.next_at,null);
 }
});
test('separa QA, resposta e falha de envio',()=>{
 const r=pipeline([row('qa',10,'qa-a'),row('failure',12,'b'),row('reply',11,'c')]);
 assert.equal(r.filter(x=>x.kind!=='qa').length,2);assert.equal(r.filter(x=>x.sent).length,0);
 assert.equal(r.filter(x=>x.answered).length,1);assert.equal(r.find(x=>x.kind==='failure').contact,undefined);
});
test('sem inferir estado inválido',()=>{
 assert.throws(()=>pipeline([row('unknown')]));assert.throws(()=>pipeline([row('sent',45)]));
});
