// Jarvis calls Atlas locally. Aggregate data only, no credentials or network.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const check=(v,msg='Dados inconsistentes')=>{if(!v)throw Error(msg)};
const text=v=>typeof v==='string' && v.trim() && v.length<=320 &&
  !/[@<>\x00-\x1f]|(?:\d[ ().+-]*){10}/.test(v);
const count=v=>Number.isSafeInteger(v)&&v>=0;
const rate=(a,b)=>b?Math.round(a/b*100)/100:null;
const hash=v=>createHash('sha256').update(v).digest('hex');
const top=(a,k)=>a.sort((x,y)=>y[k]-x[k]).slice(0,10);
function unique(rows,key){
  check(Array.isArray(rows)&&rows.length>0&&rows.length<=100000);
  const names=rows.map(r=>{check(text(r[key]));return r[key].trim().toLowerCase()});
  check(new Set(names).size===rows.length,'Agrupe registros repetidos antes da análise');
}
function source(s,context,priv){
  check(s.site===context.site&&s.period===context.period&&s.client===context.client,'Cliente, domínio ou período divergente');
  if(priv)check(s.authorized===true&&s.aggregated===true,'Exige autorização e agregados');
  return s.rows;
}
function decide(r){
  const {term,cost,clicks,attended,qualified,limit,cap}=r;
  check(text(term)&&[clicks,attended,qualified].every(count)&&attended<=qualified);
  check([cost,limit,cap].every(count)&&limit>0&&cap>0);
  check(['relevant','irrelevant','unknown'].includes(r.intent));
  const result={term,cost,clicks,qualified,attended,cpc:rate(cost,clicks),cpa:rate(cost,attended)};
  const action=(decision,reason)=>({...result,decision,reason});
  if(!clicks||!cost)return action('Aguardar','Sem custo ou cliques suficientes');
  if(r.verified!==true||r.mature!==true||r.intent==='unknown')
    return action('Aguardar','Validar atribuição, intenção e janela de conversão');
  if(r.intent==='irrelevant')return qualified? action('Revisar','Intenção e contatos divergem'):
    action('Avaliar negativa','Conferir consulta real e variantes antes de excluir');
  if(!attended)return cost>=cap? action('Avaliar pausa','Teto de teste atingido sem comparecimento'):
    action('Aguardar','Amostra insuficiente');
  if(r.sufficient!==true)return action('Aguardar','Amostra insuficiente');
  if(cost/attended>limit)return r.repeated===true? action('Reduzir','Acima do limite em períodos consolidados'):
    action('Revisar','Custo acima do limite em um período');
  if(cost/attended<limit&&r.capacity===true&&r.campaignBudgetLoss===true)
    return action('Testar aumento','Há capacidade e perda por orçamento na campanha');
  return action('Manter','Sem evidência para ampliar');
}
export function atlas(plan){
  const {client,site,period}=plan;
  check((text(client)||/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(client))&&plan.approved===true&&/^https:\/\/[a-z0-9.-]+\.[a-z]{2,63}$/.test(site)&&new URL(site).origin===site&&/^20\d\d-(0[1-9]|1[0-2])$/.test(period));
  const out={client,site,period,review:'Jarvis / Denis',public:null,organic:null,ads:null,ga4:null};
  if(plan.sample){
    const rows=source(plan.sample,plan,false);unique(rows,'query');check(rows.length===10);
    const tally=new Map(),domain=new URL(site).hostname.replace(/^www\./,'');
    const own=d=>d===domain||d.endsWith('.'+domain);
    out.public=rows.map(r=>{
      check(Array.isArray(r.urls)&&r.urls.length===5&&new Set(r.urls).size===5);
      const domains=new Set(r.urls.map(u=>{
        const url=new URL(u);check(['https:','http:'].includes(url.protocol)&&!url.username&&!url.password);
        return url.hostname.replace(/^www\./,'');
      }));
      for(const d of domains)if(!own(d))tally.set(d,(tally.get(d)||0)+1);
      return {query:r.query,found:[...domains].some(own),domains:[...domains]};
    });
    out.references=[...tally].sort((a,b)=>b[1]-a[1]).slice(0,5);
  }
  if(plan.gsc){
    const rows=source(plan.gsc,plan,true);unique(rows,'query');
    out.organic=top(rows.map(({query,clicks,impressions,position})=>{
      check(count(clicks)&&count(impressions)&&impressions>=clicks&&Number.isFinite(position)&&position>=1);
      return {query,clicks,impressions,position,ctr:rate(100*clicks,impressions)};
    }),'clicks');
  }
  if(plan.ads){
    const rows=source(plan.ads,plan,true);unique(rows,'term');
    check(plan.ads.unit==='BRL_centavos'&&plan.ads.attribution==='search_term','Exige atribuição por termo');
    const all=rows.map(r=>{
      if(r.attended!=null)return decide(r);
      check(text(r.term)&&count(r.cost)&&count(r.clicks)&&(r.qualified==null||count(r.qualified)));
      return {term:r.term,cost:r.cost,clicks:r.clicks,qualified:r.qualified??null,attended:null,
        cpc:rate(r.cost,r.clicks),cpa:null,decision:'Aguardar',reason:'Sem atribuição de comparecimentos'};
    });
    out.ads={bySpend:top([...all],'cost'),exceptions:all.filter(r=>r.decision==='Avaliar negativa'||(r.attended===0&&r.cost>0))};
  }
  if(plan.ga4){
    const rows=source(plan.ga4,plan,true);unique(rows,'channel');
    out.ga4=rows.map(({channel,sessions,contactEvents})=>{
      check(count(sessions)&&count(contactEvents));return {channel,sessions,contactEvents};
    });
  }
  check(out.public||out.organic||out.ads||out.ga4,'Sem fonte');
  return out;
}
export function coordinate(plan,hermes){
  const analysis=atlas(plan);
  let pdfHash=null;
  if(hermes){
    check(hermes.site===plan.site&&hermes.period===plan.period&&hermes.client===plan.client&&
      hermes.state==='review'&&Buffer.isBuffer(hermes.pdf)&&hermes.pdf.subarray(0,5).toString()==='%PDF-'&&
      hermes.pdf.subarray(-1024).includes('%%EOF')&&hash(hermes.pdf)===hermes.pdf_sha256,'Revisão Hermes incompatível');
    pdfHash=hermes.pdf_sha256;
  }
  return {analysis,pdfHash,inputHash:hash(JSON.stringify(plan)),stage:pdfHash?'review':'atlas-only',send:false};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [input,output,receipt,pdf]=process.argv.slice(2);
    check(input&&output&&Boolean(receipt)===Boolean(pdf));
    const read=p=>JSON.parse(readFileSync(p,'utf8'));
    const record=coordinate(read(input),receipt?{...read(receipt),pdf:readFileSync(pdf)}:null);
    writeFileSync(output,JSON.stringify(record,null,2),{flag:'wx',mode:0o600});
    console.log('Atlas •',record.stage,'• revisão de Jarvis e Denis • sem envio');
  }catch{console.error('Atlas interrompido. Verifique fonte, vínculo e destino.');process.exitCode=1}
}
