// Local review only. Never invoke network, Hermes, messaging or campaign APIs.
import {insights} from './insights.mjs';
import {coordinate} from './atlas.mjs';
import {geoEvidence} from '../site-monitor.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const check=v=>{if(!v)throw Error('Fonte ou período incompatível')};
const esc=v=>String(v??'—').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const brl=c=>c==null?'—':(c/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
export const titles=['Sua visibilidade no Google','Sua presença nas inteligências artificiais','Seus concorrentes','A saúde do seu site','A geração de oportunidades comerciais','Seu plano de ação personalizado'];
const table=(cols,rows)=>'<div class="scroll"><table><thead><tr>'+cols.map(c=>'<th>'+esc(c)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
const note=s=>'<p>'+esc(s)+'</p>';
const key=(n,s)=>'<div class="key"><strong>'+esc(n)+'</strong><span>'+esc(s)+'</span></div>';
const section=(i,summary,body)=>'<section id="s'+i+'"><header>MeuLocal &nbsp; / &nbsp; '+String(i).padStart(2,'0')+' de 06</header><h2>'+titles[i-1]+'</h2><p><b>O que você recebe</b> · '+esc(summary)+'</p>'+body+'</section>';
// Manually reviewed public aggregates only. Never infer a zero, trend or response rate.
function localReputation(p){
 const x=p.reputation;
 const title='<h3>Reputação local</h3>';
 if(x==null)return title+note('Sem fonte pública confirmada para a unidade neste período.');
 const label=v=>typeof v==='string'&&v.trim().length>0;
 check(x.client===p.client&&x.site===p.site&&x.period===p.period&&x.verifiedUnit===true&&
  /^\d{4}-\d{2}-\d{2}$/.test(x.date)&&x.date.slice(0,7)===p.period&&
  new Date(x.date).toISOString().slice(0,10)===x.date&&label(x.source)&&
  Array.isArray(x.peers)&&x.peers.length<=5);
 const rows=[x.unit,...x.peers],urls=new Set();
 const data=rows.map(r=>{
  check(r&&label(r.name)&&Number.isFinite(r.rating)&&r.rating>=1&&r.rating<=5&&
   Number.isSafeInteger(r.count)&&r.count>0&&label(r.url));
  const u=new URL(r.url);
  check(u.protocol==='https:'&&!u.username&&!u.password&&u.hostname===new URL(x.unit.url).hostname&&!urls.has(u.pathname));
  urls.add(u.pathname);
  return [r.name,r.rating.toLocaleString('pt-BR'),r.count];
 });
 return title+note(x.source+' · Consulta em '+x.date.split('-').reverse().join('/')+'. A fonte pode ter atraso de atualização.')+
  table(['Unidade','Nota de 1 a 5','Avaliações'],data)+
  rows.map(r=>'<a href="'+esc(r.url)+'">'+esc(r.name)+'</a>').join(' · ')+
  (label(x.themes)?note('Temas nos comentários visíveis na amostra — '+x.themes):'')+
  note('A nota e o total não medem a qualidade do serviço. Sem histórico verificado, não calculamos novas avaliações ou taxa de resposta.');
}
function validate(p){
 const {audit:a,editorial:e}=p;
 for(const s of [a,e])check(s&&s.site===p.site&&s.client===p.client&&s.period===p.period);
 check(/^\d{4}-\d\d-\d\d$/.test(a.date)&&a.date.slice(0,7)===p.period&&new Date(a.date).toISOString().slice(0,10)===a.date);
 check(Array.isArray(a.pages)&&a.pages.length&&new Set(a.pages.map(r=>r.path)).size===a.pages.length);
 const status=n=>Number.isInteger(n)&&n>=100&&n<600;
 for(const r of a.pages){
  check(/^\/(?!\/)/.test(r.path)&&new URL(r.path,p.site).origin===p.site&&status(r.code)&&/^[a-f0-9]{64}$/.test(r.sha));
  for(const k of ['title','h1','description','canonical','phone','wa','gtm'])check(typeof r[k]==='boolean');
 }
 check(status(a.sitemap)&&Array.isArray(a.routes)&&a.routes.every(h=>/^[a-z0-9.-]+$/.test(h)));
 check(Array.isArray(e.actions)&&e.actions.length>0&&[e.name,e.geo,e.technical,e.commercial,...e.actions].every(s=>typeof s==='string'&&s.trim()));
}
// Bridge a completed, supervised monthly run. Match the result to the
// existing tenant and month instead of trusting a detached PDF.
export function fromMonitor(p,run,previous){
 check(run.site===p.site&&run.period===p.period&&run.businessId===p.client&&
   run.state==='review'&&run.geo===geoEvidence(p.geo,p.site,p.period));
 return monthly({...p,generative:run.generative??null},{previous,hermes:{client:run.businessId,period:run.period,
   site:run.site,state:run.state,pdf:run.pdf,pdf_sha256:run.pdf_sha256}});
}
export function monthly(p,{previous,hermes}={}){
 validate(p);
 const {analysis:r,stage}=coordinate(p,hermes),{editorial:e,audit:a}=p;
 const count=(audit,k)=>audit.pages.filter(x=>x[k]).length;
 const hits=rows=>rows.filter(x=>x.found).length;
 const geo=geoEvidence(p.geo,p.site,p.period);
 const delta=[];
 const prior=(label,n,m)=>delta.push([label,n,m,m-n]);
 let change='Primeira medição disponível. Sem comparação mensal.';
 if(previous){
  validate(previous);
  const old=coordinate(previous).analysis;
  const d=new Date(p.period+'-01');d.setUTCMonth(d.getUTCMonth()-1);
  check(old.client===r.client&&old.site===r.site&&old.period===d.toISOString().slice(0,7));
  const samePaths=x=>JSON.stringify(x.pages.map(row=>row.path).sort());
  if(samePaths(a)===samePaths(previous.audit)){
    for(const [k,label] of [['description','Páginas com descrição'],['title','Páginas com título'],['h1','Páginas com H1']])
      prior(label,count(previous.audit,k),count(a,k));
  }
  const terms=x=>JSON.stringify(x?.map(i=>i.query).sort());
  change=old.public&&r.public&&terms(old.public)===terms(r.public)
    ?'Mesmas buscas no mês anterior: '+hits(old.public)+'/10. Variação em buscas com presença: '+(hits(r.public)-hits(old.public))+'.'
    :'Amostras diferentes ou ausentes. Comparativo indisponível.';
 }
 const extra=insights(p,previous,table,note);
 const organic=r.organic?table(['Consulta','Cliques','Impressões','CTR','Posição'],r.organic.map(x=>[x.query,x.clicks,x.impressions,x.ctr==null?null:x.ctr+'%',x.position])):note('Search Console indisponível. Cliques, impressões e posição no Google não foram medidos.');
 const adTable=rows=>table(['Termo','Gasto','Cliques','CPC','Atendimentos','Custo por atendimento','Proposta','Motivo'],rows.map(x=>[x.term,brl(x.cost),x.clicks,brl(x.cpc),x.attended,brl(x.cpa),x.decision,x.reason]));
 const extras=r.ads?.exceptions.filter(x=>!r.ads.bySpend.includes(x))??[];
 const paid=r.ads?adTable(r.ads.bySpend)+(extras.length?'<h3>Outros termos a revisar</h3>'+adTable(extras):''):note('Sem Google Ads. Não há base para aumentar, cortar ou negativar termos. O custo por clique sozinho não revela o retorno.');
 const sample=r.public?key(hits(r.public)+'/10','buscas com o domínio entre as cinco fontes web coletadas por consulta')+note('Amostra de busca pública, sem equivalência com posições no Google ou recomendações de IA. '+change)+
 table(['Buscas acompanhadas','Presença','Ação editorial'],r.public.map((x,i)=>[x.query,x.found?'Sim':'Não',p.sample.rows[i].action])):note('Sem amostra web.');
 const channels=new Map();
 for(const h of a.routes)channels.set(h,(channels.get(h)||0)+1);
 const contacts=r.ga4?table(['Canal','Sessões','Eventos de contato'],r.ga4.map(x=>[x.channel,x.sessions,x.contactEvents])):note('GA4 indisponível. Sem contagem de sessões ou eventos. Links observados não comprovam cliques, conversas ou marcações.');
 const total=a.pages.length,ok=a.pages.filter(x=>x.code>=200&&x.code<300).length;
 const coverage=k=>count(a,k)+' de '+total;
 return '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\';style-src \'unsafe-inline\'"><title>'+esc(e.name)+' • MeuLocal</title><style>'+style+'</style><main><div class="cover"><header>MEULOCAL &nbsp; / &nbsp; REVISÃO INTERNA</header><h1>'+esc(e.name)+'</h1>Monitoramento SEO e GEO &nbsp; · &nbsp; '+esc(a.date.split('-').reverse().join('/'))+'</div>'+
 section(1,'Buscas prioritárias e análise de reputação local conforme as fontes disponíveis.',localReputation(p)+sample+ '<h3>Consultas orgânicas por cliques</h3>'+organic+'<h3>Termos pagos por investimento</h3>'+paid)+
 section(2,'Avaliação das informações disponíveis para responder a dúvidas de pacientes.',key(geo==null?'Sem medição':geo+'/10',geo==null?'Não há respostas de IA documentadas para este período.':'menções em dez respostas documentadas')+note(e.geo)+extra.ai)+
 section(3,'Domínios mais frequentes na amostra, contados uma vez por consulta.',r.references?.length?table(['Domínio de referência','Buscas com presença'],r.references)+note('Até cinco referências. Empates seguem a ordem de coleta. A frequência não mede participação de mercado.') :note('Nenhuma referência disponível.'))+
 section(4,'Verificação do HTML inicial e da resposta do servidor.',key(ok+'/'+total,'endereços com resposta HTTP de sucesso na coleta pontual')+table(['Verificação','Resultado'],[['Título da página',coverage('title')],['Descrição',coverage('description')],['Título principal H1',coverage('h1')],['URL canônica',coverage('canonical')],['/sitemap.xml','HTTP '+a.sitemap]])+note(e.technical)+extra.tech+(delta.length?table(['Mesmos endereços','Anterior','Atual','Variação'],delta):''))+
 section(5,'Canais de contato e destinos dos botões individuais de agendamento.',table(['Canal','Páginas com link ou código'],[['Telefone',coverage('phone')],['WhatsApp',coverage('wa')],['Tag Manager',coverage('gtm')]])+table(['Destino','Botões'],[...channels])+note(e.commercial)+contacts)+
 section(6,'Prioridades para o próximo ciclo.',extra.trend+e.actions.map(s=>'<article>'+esc(s)+'</article>').join('')+note('As ações dependem de aprovação. Nenhuma alteração foi executada.'))+
 '<footer>'+esc(r.site)+' · '+(stage==='review'?'PDF conferido por hash, pendente de revisão humana.':'Atlas · sem validação do Hermes Desktop.')+'</footer></main></html>';
}
const style=`
*{box-sizing:border-box}body{margin:0;background:#ebf3f1;color:#12333d;font:16px/1.48 Arial,sans-serif}
main{max-width:920px;margin:auto;background:white}section,.cover,footer{padding:30px 5%}
.cover,footer{background:#102f3a;color:white}header,h3,b{color:#006e62}header{font-weight:bold;font-size:12px;letter-spacing:1px}
.cover header{color:#a2f0d8}h1{font-size:44px;margin:12px 0}h2{font-size:26px;margin:12px 0;line-height:1.15}
.key,article{background:#e8f7f1;padding:16px;margin:12px 0}.key strong{color:#03675d;font-size:23px;margin-right:12px}
section{border-bottom:1px solid #cfdfdb}.scroll{overflow:auto}table{width:100%;border-collapse:collapse;font-size:14px}
th,td{text-align:left;padding:9px 5px;border-bottom:1px solid #d5e5e3;overflow-wrap:anywhere}th{color:#006e62}td:first-child{font-weight:bold}
@media(max-width:520px){body{font-size:15px}table{font-size:13px}h2{font-size:23px}th,td{padding:8px 3px}table:has(th:nth-child(5)){min-width:560px}}
@media print{@page{size:A4;margin:11mm}body{font-size:10.5pt;line-height:1.28;background:white}p{margin:8px 0}h2{font-size:22px;margin:9px 0}.key{padding:10px;margin:8px 0}section{padding:14px 0}section:nth-of-type(2),section:nth-of-type(5){break-before:page}
tr,article,.key{break-inside:avoid}h2,h3{break-after:avoid}.scroll{overflow:visible}table{font-size:9pt}th,td{padding:5px}footer{font-size:9pt;padding:8px}article{padding:10px;margin:6px 0}section{padding:10px 0}.cover{padding:16px}h1{font-size:27px}}`;
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const [input,output,prev]=process.argv.slice(2);
 const read=f=>JSON.parse(readFileSync(f,'utf8'));
 writeFileSync(output,monthly(read(input),{previous:prev?read(prev):undefined}),{flag:'wx',mode:0o600});
}
