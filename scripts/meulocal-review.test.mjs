import test from 'node:test';
import assert from 'node:assert/strict';
import {review} from './meulocal-review.mjs';
import {normalizeSite} from '../lib/site-intake.ts';
const id='12345678-1234-1234-1234-123456789012',site='https://demo.example';
test('site público, sem parâmetros ou dados de acesso',()=>{
 assert.equal(normalizeSite('demo.example/a?b=c'),site);
 for(const bad of ['127.0.0.1','localhost','https://user@demo.example','file:///xyz','app.local','192.168.1.1'])assert.equal(normalizeSite(bad),null);
});
test('revisão salva o PDF antes de liberar para conferência',async()=>{
 const log=[];
 await review(id,site,(k,s,from,b)=>log.push(b.state),s=>{assert.equal(s,site);return Buffer.from('%PDF-'+ ' '.repeat(1300)+'%%EOF')},()=>log.push('saved'));
 assert.deepEqual(log,['running','saved','review']);
});
test('pedido já assumido não executa o motor e arquivo inválido não entra em revisão',async()=>{
 let runs=0;
 await assert.rejects(review(id,site,()=>{throw Error()},()=>runs++));
 assert.equal(runs,0);
 const states=[];
 await assert.rejects(review(id,site,(k,s,f,b)=>states.push(b.state),()=>Buffer.from('bad')));
 assert.deepEqual(states,['running','failed']);
});
