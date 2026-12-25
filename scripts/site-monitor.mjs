/** Node 24, operator's Mac only. No campaign, CRM mutation, newsletter or delivery. */
import {searchAI} from './atlas/search-ai.mjs';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { calculateReputationScore } from '../lib/reputation-score.ts';
import { decryptToken, refreshGoogleAccessToken } from '../lib/google-business-server.ts';

const digest = value => createHash('sha256').update(value).digest('hex');
const val = (doc,key) => doc?.fields?.[key]?.stringValue;
const check = (v,reason) => { if(!v) throw Error(reason) };
const month = /^20\d\d-(0[1-9]|1[0-2])$/;
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const day = d => new Date(d).toISOString().slice(0,10);
async function json(url,headers,body){
  const res=await fetch(url,{headers,method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,
    redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
  check(res.ok,'Fonte indisponível: HTTP '+res.status);
  return res.json();
}
async function one(table,fields,filters){
  const key=process.env.MEULOCAL_SERVICE_ROLE_KEY;
  const url=process.env.MEULOCAL_SUPABASE_URL;
  check(key && /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url),'Supabase MeuLocal ausente');
  const q = new URLSearchParams({select:fields,limit:'2'});
  for(const [k,v] of Object.entries(filters))q.set(k,'eq.'+v);
  const rows=await json(url+'/rest/v1/'+table+'?'+q,{apikey:key,Authorization:'Bearer '+key});
  check(rows.length===1,'Vínculo ausente ou ambíguo');
  return rows[0];
}
export async function searchConsole(site,period,token,request=json){
  if(!token)return null;
  check(month.test(period),'Período inválido');
  const startDate=period+'-01', date=new Date(startDate);
  date.setUTCMonth(date.getUTCMonth()+1);
  const endDate=day(date.valueOf()-86400000);
  const data=await request('https://www.googleapis.com/webmasters/v3/sites/'+encodeURIComponent(site+'/')+'/searchAnalytics/query',
    {Authorization:'Bearer '+token,'Content-Type':'application/json'},{startDate,endDate,type:'web',dataState:'final'});
  const row=data.rows?.[0];
  if(!row)return null;
  check([row.clicks,row.impressions,row.ctr,row.position].every(Number.isFinite),'Métricas inválidas');
  return {clicks:row.clicks,impressions:row.impressions,ctr:row.ctr,position:row.position};
}
export function reputation({averageRating,totalReviewCount,reviews,truncated},now=Date.now()){
  check(!truncated && reviews.length===totalReviewCount,'Amostra de avaliações incompleta');
  if(!reviews.length)return null;
  check(Number.isFinite(averageRating)&&averageRating>=1&&averageRating<=5,'Nota inválida');
  const dates=reviews.map(x=>Date.parse(x.createTime));
  check(dates.every(x=>Number.isFinite(x)&&x<=now),'Datas incompletas');
  const recent=dates.filter(x=>now-x<30*86400000).length;
  const rate=Math.round(100*reviews.filter(r=>r.reviewReply).length/reviews.length);
  const score=calculateReputationScore({reviewCount:totalReviewCount,rating:averageRating,
    responseRate:rate,reviewsLast30d:recent,competitorAvgReviews:null});
  return {rating:averageRating,count:totalReviewCount,rate,recent,score:score.score,
    attention:reviews.filter(r=>['ONE','TWO','THREE'].includes(r.starRating)&&!r.reviewReply).length};
}
// Separate, transient operator view. No review text, Google content or scores in Firestore/PDF.
export async function liveReputation(conn,request=json,refresh=async c=>refreshGoogleAccessToken(decryptToken(c.refresh_token_ciphertext))){
  const {google_account_id:a,google_location_id:l}=conn;
  check(/^accounts\/\d+$/.test(a)&&/^locations\/\d+$/.test(l),'Unidade inválida');
  const token=(await refresh(conn)).access_token;
  check(token,'Google não conectado');
  const reviews=[],ids=new Set();
  let next,count,rating;
  for(let page=0;page<20;page++){
    const q=new URLSearchParams({pageSize:'50',orderBy:'updateTime desc'});
    if(next)q.set('pageToken',next);
    const data=await request('https://mybusiness.googleapis.com/v4/'+a+'/'+l+'/reviews?'+q,{Authorization:'Bearer '+token});
    if(!page){count=data.totalReviewCount??0;rating=data.averageRating}
    check((data.totalReviewCount??count)===count,'Total mudou durante consulta');
    for(const r of data.reviews||[]){
      check(r.reviewId&&!ids.has(r.reviewId),'Identidade da avaliação inválida');
      ids.add(r.reviewId);
      reviews.push({createTime:r.createTime,starRating:r.starRating,reviewReply:Boolean(r.reviewReply)});
    }
    next=data.nextPageToken;
    if(!next)break;
  }
  return reputation({averageRating:rating,totalReviewCount:count,reviews,truncated:Boolean(next)});
}
// Optional operator evidence. Count only complete, dated observations for this site and month.
export function geoEvidence(rows,site,period){
  if(!rows)return null;
  check(Array.isArray(rows)&&rows.length===10,'Exatamente dez observações GEO');
  const ids=new Set();
  for(const r of rows){
    check(r.site===site && typeof r.question==='string' && r.question.trim() &&
      typeof r.model==='string' && r.model.trim() && typeof r.mentioned==='boolean' &&
      typeof r.evidence==='string' && r.evidence.trim() && day(r.date)===r.date &&
      r.date.slice(0,7)===period,'Observação GEO sem evidência');
    ids.add(r.question.trim().toLowerCase());
  }
  check(ids.size===10,'Perguntas GEO repetidas');
  return rows.filter(r=>r.mentioned).length;
}
export async function analyze(plan,engine,read=one,search=searchConsole,live=liveReputation){
  const {site,requestId,businessId,period}=plan;
  check(plan.approved===true && plan.consent===true && typeof site==='string' &&
    /^https:\/\/(?:[a-z0-9-]+\.)+[a-z]{2,63}$/.test(site) && !/\.(local|internal|localhost|test|invalid|lan|home|onion)$/.test(site)
    && new URL(site).origin===site && /^[a-f0-9]{64}$/.test(requestId),'Aprovação, aceite ou site inválido');
  const {firestoreApi:api,processRequest,hermes}=engine;
  const root=await api('/seo_requests/'+requestId);
  check(val(root,'site')===site&&val(root,'origin')==='radar-home'&&val(root,'profile')==='seo-intel'&&
    val(root,'tier')==='manual-review'&&root.fields.review_required?.booleanValue===true,'Pedido fora do Radar');
  let id=requestId,metrics=null,local=null,generative=null;
  const warnings=[];
  const geo=geoEvidence(plan.geo,site,period);
  if(period!==undefined){
    check(month.test(period)&&period<day(Date.now()).slice(0,7)&&uuid.test(businessId)&&
      ['review','accepted','delivered'].includes(val(root,'state')),'Ciclo inválido ou diagnóstico inicial incompleto');
    const company=await read('businesses','website',{id:businessId});
    check(new URL(company.website).origin===site,'Domínio divergente');
    const owner=await read('customer_accounts','user_id',{business_id:businessId,payment_status:'active'});
    check(uuid.test(owner.user_id),'Conta inválida');
    id=digest(['site-monitor-v1',businessId,site,period].join('|'));
    const fields=Object.fromEntries(Object.entries({site,profile:'seo-intel',origin:'radar-home',tier:'site-monitor',
      state:'pending',period,business_id:businessId,source_request:requestId,created_at:new Date().toISOString()})
      .map(([k,stringValue])=>[k,{stringValue}]));
    fields.review_required={booleanValue:true};
    // create-only: existing or uncertain cycles must be reconciled, never regenerated.
    await api('/seo_requests?documentId='+id,'POST',{fields});
    try{metrics=await search(site,period,process.env.GSC_READONLY_TOKEN)}catch{warnings.push('Search Console indisponível')}
    if(plan.gscAIApproved===true){
      try{
        const result=await searchAI(site,period,process.env.GSC_READONLY_TOKEN,json);
        if(result)generative={...result,client:businessId,authorized:true,aggregated:true};
        else warnings.push('Google IA sem dados suficientes');
      }catch{warnings.push('Relatório de IA do Google indisponível')}
    }
    if(plan.googleReadApproved===true){
      try{
        const conn=await read('google_business_connections','google_account_id,google_location_id,refresh_token_ciphertext',
          {user_id:owner.user_id,business_id:businessId,status:'connected'});
        local=await live(conn);
      }catch{warnings.push('Perfil Google indisponível ou amostra incompleta')}
    }
  }else check(!businessId&&!plan.googleReadApproved&&!plan.gscAIApproved,'Diagnóstico inicial somente público');
  let pdf;
  await processRequest({id,site,api,run:async domain=>{pdf=await hermes(domain);return pdf}});
  const receipt=await api('/seo_requests/'+id);
  check(val(receipt,'state')==='review'&&val(receipt,'pdf_sha256')===digest(pdf),'Reconciliar revisão');
  if(period!==undefined)check(val(receipt,'business_id')===businessId&&val(receipt,'period')===period&&
    val(receipt,'site')===site&&val(receipt,'source_request')===requestId,'Reconciliar vínculo mensal');
  return {id,site,period,metrics,generative,local,pdf,warnings,geo,businessId,state:val(receipt,'state'),pdf_sha256:val(receipt,'pdf_sha256')};
}
export function report({site,period,metrics:m,generative,pdf,warnings,geo}){
  const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  return `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; object-src data:">
  <title>Análise de site · Resultado com IA</title>
  <style>body{font:17px/1.6 system-ui;color:#172f42;margin:4% auto;padding:0 5%;max-width:950px}
  b{color:#006d65}h1{line-height:1.15}section{background:#edf6f6;padding:1em;border-radius:12px}object{margin-top:24px;width:100%;height:90vh}</style>
  <b>RESULTADO COM IA · ${esc(period||'Diagnóstico inicial')}</b><h1>${esc(site)}</h1>
  ${period?'<section><b>Pesquisa orgânica · Search Console</b><br>'+ (m?
    m.clicks+' cliques · '+m.impressions+' impressões · CTR '+(100*m.ctr).toFixed(1)+'% · posição média '+m.position.toFixed(1):
    'Sem dados confirmados para o período.')+'<br>Reputação local disponível apenas em consulta autorizada no MeuLocal.</section>':''}
  <p>${warnings.map(esc).join(' · ')}</p>
  ${generative?'<p>Experiências de IA do Google · '+generative.ai.clicks+' cliques e '+generative.ai.impressions+' impressões, já incluídos no total da busca.</p>':''}
  <h2>Diagnóstico SEO e GEO</h2><p>${geo==null?'A auditoria técnica não comprova menções em respostas de IA.':'Menções observadas na amostra documentada de dez perguntas: '+geo+'/10.'}</p>
  <object type="application/pdf" data="data:application/pdf;base64,${pdf.toString('base64')}">Abra o diagnóstico PDF que acompanha o relatório.</object></html>`;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    check(process.argv[2]==='--review'&&process.argv[3]&&process.env.RCIA_ROOT&&process.env.REVIEW_DIR,'Falta configuração local');
    process.umask(0o077);
    const engine=await import(pathToFileURL(resolve(process.env.RCIA_ROOT,'scripts/seo-hermes.mjs')).href);
    const plan=JSON.parse(readFileSync(process.argv[3],'utf8'));
    const result=await analyze(plan,engine);
    const atlas=plan.atlas&&result.period
      ?(await import('./atlas/monthly.mjs')).fromMonitor(plan.atlas,result,plan.previousAtlas):null;
    const dir=join(resolve(process.env.REVIEW_DIR),result.id);
    mkdirSync(dir,{mode:0o700});
    for(const [file,body] of [['diagnostico.pdf',result.pdf],['revisao.html',report(result)]])
      writeFileSync(join(dir,file),body,{mode:0o600,flag:'wx'});
    if(atlas)writeFileSync(join(dir,'atlas.html'),atlas,{mode:0o600,flag:'wx'});
    console.log('Revisão pendente. Nenhum envio.',result.id,result.warnings);
    if(result.local&&process.stdout.isTTY)console.table(result.local);
  }catch(e){console.error('Processamento interrompido. Confira o pedido antes de tentar novamente.',e.status||'');process.exitCode=1}
}
