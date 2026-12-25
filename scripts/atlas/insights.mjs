import {metrics,localPath} from './search-ai.mjs';
function check(ok){if(!ok)throw Error('Evidência incompatível')}
const count=(rows,predicate)=>rows.filter(predicate).length;
const direct=e=>count(e.answers,x=>x.status==='direct');
const ld=e=>count(e.pages,x=>x.jsonld>x.bad);
const signature=(rows,f)=>JSON.stringify(rows.map(f).sort());
const labels={direct:'Direta',partial:'Parcial',gap:'Lacuna'};
function validate(p){
 const {generative:g,evidence:e}=p;
 for(const x of [g,e])if(x!=null)check(x.client===p.client&&x.site===p.site&&x.period===p.period);
 if(g){
  check(g.authorized===true&&g.aggregated===true&&p.period>='2026-06');
  metrics(g.ai);metrics(g.overall);
  check(g.ai.impressions<=g.overall.impressions&&g.ai.clicks<=g.overall.clicks&&g.pages.length<=10);
  for(const x of g.pages){check(localPath(p.site,p.site+x.path)===x.path);metrics(x)}
 }
 if(!e)return;
 const pages=new Map(p.audit.pages.map(x=>[x.path,x.sha]));
 check(e.pages.length===pages.size&&new Set(e.pages.map(x=>x.path)).size===pages.size);
 for(const x of e.pages)check(pages.has(x.path)&&pages.get(x.path)===x.sha&&Number.isSafeInteger(x.jsonld)&&Number.isSafeInteger(x.bad)&&x.jsonld>=x.bad&&x.bad>=0&&typeof x.registration==='boolean'&&typeof x.micro==='boolean');
 check(new Set(e.answers.map(x=>x.question)).size===e.answers.length);
 for(const x of e.answers)check(pages.has(x.path)&&Object.hasOwn(labels,x.status)&&x.question.trim()&&x.finding.trim());
 check(new Set(e.lab.map(x=>x.path)).size===e.lab.length);
 for(const x of e.lab)check(pages.has(x.path)&&x.date.slice(0,7)===p.period&&x.method&&x.version&&x.profile&&
  [x.performance,x.accessibility,x.seo,x.lcp,x.cls,x.tbt].every(v=>Number.isFinite(v)&&v>=0)&&Math.max(x.performance,x.accessibility,x.seo)<=100);
}
export function insights(p,prev,table,note){
 validate(p);if(prev)validate(prev);
 const {generative:g,evidence:e}=p,old=prev?.evidence,prior=prev?.generative;
 const changes=[];
 function add(k,a,b){changes.push([k,a,b,Number((b-a).toFixed(4))])}
 let ai='<h3>Experiências de IA na Pesquisa Google</h3>';
 if(g){
  ai+=table(['Recorte','Cliques','Impressões'],[['Total da pesquisa',g.overall.clicks,g.overall.impressions],['IA incluída no total',g.ai.clicks,g.ai.impressions],...g.pages.map(x=>[x.path,x.clicks,x.impressions])]);
  if(g.overall.impressions)ai+=note((100*g.ai.impressions/g.overall.impressions).toFixed(1)+'% das impressões em experiências de IA. As páginas são um recorte e não devem ser somadas ao total.');
  if(prior)for(const [k,label] of [['clicks','Cliques'],['impressions','Impressões']])add(label+' em IA',prior.ai[k],g.ai[k]);
 }else ai+=note('Sem medição do Search Console para este recorte.');
 let tech='';
 if(e){
  if(e.answers.length)ai+='<h3>Respostas disponíveis no site</h3>'+note(direct(e)+' de '+e.answers.length+' respostas diretas. A cobertura não comprova citações por IA.')+table(['Pergunta','Página','Cobertura','Observação'],e.answers.map(x=>[x.question,x.path,labels[x.status],x.finding]));
  tech+=table(['HTML inicial','Páginas'],[['JSON-LD com sintaxe legível',ld(e)],['JSON-LD com erro',count(e.pages,x=>x.bad)],['Indícios de microdados ou RDFa',count(e.pages,x=>x.micro)],['Menção a CRO',count(e.pages,x=>x.registration)]])+note('A presença de marcação ou registro não confirma validade ou autoria.');
  if(e.lab.length)tech+='<h3>Laboratório móvel · simulação</h3>'+table(['Página','Desempenho','Acessibilidade','SEO','LCP (ms)','CLS','TBT (ms)'],e.lab.map(x=>[x.path,x.performance,x.accessibility,x.seo,Math.round(x.lcp),x.cls.toFixed(3),Math.round(x.tbt)]))+note('Sem medição de usuários reais.');
  if(old){
   const qs=x=>signature(x.answers,q=>JSON.stringify([q.question,q.path]));
   if(e.answers.length&&qs(e)===qs(old))add('Respostas diretas',direct(old),direct(e));
   if(signature(e.pages,x=>x.path)===signature(old.pages,x=>x.path))add('Páginas com JSON-LD legível',ld(old),ld(e));
   for(const x of e.lab){
    const y=old.lab.find(r=>r.path===x.path&&r.version===x.version&&r.method===x.method&&r.profile===x.profile);
    if(y){add('LCP (ms) '+x.path,Math.round(y.lcp),Math.round(x.lcp));add('CLS '+x.path,y.cls,x.cls)}
   }
  }
 }
 return {ai,tech,trend:changes.length?table(['Indicador','Anterior','Atual','Variação'],changes):note('Sem base comparável para os novos indicadores.')};
}
