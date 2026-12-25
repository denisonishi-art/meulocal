'use client';
import {useEffect,useState} from 'react';
import {ChevronDown,Search,ArrowRight,FlaskConical,CalendarDays} from 'lucide-react';
import {pipeline,steps,type Entry,type Kind} from '../../lib/jarvis-pipeline';
import './jarvis.css';

const stamp=(s:string)=>new Date(s).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',year:'2-digit',hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'});
const date=(s:string)=>s.split('-').reverse().join('/');
const norm=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
type Row=ReturnType<typeof pipeline>[number];
export default function JarvisPanel({revision}:{revision:number}){
 const [requests,setRequests]=useState<{id:string;site:string;name:string;email:string;consent_at:string;state:string}[]|null>(null);
 const [rows,setRows]=useState<Row[]>([]),[checked,setChecked]=useState(''),[error,setError]=useState('');
 const [query,setQuery]=useState(''),[stage,setStage]=useState(''),[group,setGroup]=useState('all');
 useEffect(()=>{
  const ctrl=new AbortController();
  setChecked('');setError('');setRows([]);setRequests(null);
  (async()=>{
    try{
     const r=await fetch('/api/admin/jarvis',{cache:'no-store',signal:ctrl.signal});
     if(r.status===401){if(!ctrl.signal.aborted)setError('Sessão expirada. Entre novamente.');return}
     if(!r.ok)throw Error();
     const j=await r.json();
     if(!ctrl.signal.aborted){setRequests(j.requests??null);setRows(pipeline(j.events as Entry[]));setChecked(stamp(j.checked))}
    }catch{if(!ctrl.signal.aborted)setError('Não foi possível consultar o histórico completo. Tente atualizar.')}
  })();
  return ()=>ctrl.abort();
 },[revision]);
 const today=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
 const commercial=rows.filter(x=>x.kind!=='qa');
 const filters:[string,string,(r:Row)=>boolean][]=[
  ['all','Clínicas',()=>true],['sent','Com envio',r=>r.sent],['answer','Responderam',r=>r.answered],
  ['needs','Exigem ação',r=>r.needs||Boolean(r.next_at&&r.next_at<=today)],['won','Clientes',r=>r.kind==='won']
 ];
 const selected=filters.find(f=>f[0]===group)??filters[0];
 const visible=commercial.filter(r=>selected[2](r)&&(!stage||r.kind===stage)&&norm(r.clinic).includes(norm(query)));
 return <div className="jp">
  <div className="jpBand"><div><small>MEULOCAL &nbsp; / &nbsp; SEO + GEO</small>
   <h2>Monitoramento de sites</h2><p>Jarvis acompanha a prospecção. Hermes e Atlas apoiam o diagnóstico.</p></div>
   <div><strong>R$ 497 <small>/ mês</small></strong><p><CalendarDays size={15}/> Retomada em 11/01/2027</p></div></div>
  {error?<p role="alert">{error} {error.includes('Sessão')&&<a href="/admin-login">Entrar</a>}</p>:!checked?<p role="status">Consultando registros…</p>:<>
  <div className="jpBox" style={{padding:18,overflowWrap:'anywhere'}}>
   <h2>Diagnósticos solicitados no MeuLocal</h2>
   {!requests?<p>Fila de diagnósticos indisponível.</p>:!requests.length?<p>Nenhum pedido recebido.</p>:<>
   <small>Últimos 100 pedidos · Fora do piloto de prospecção</small>
   {requests.map(r=><details key={r.id}><summary>{stamp(r.consent_at)} · {r.site} · {new Map([['pending','Aguardando análise'],['running','Em análise'],['review','Em revisão'],['failed','Verificar falha'],['delivered','Entregue']]).get(r.state)||'Conferir'}</summary>
    <p>{r.name} · {r.email}</p><small>Protocolo {r.id}</small></details>)}</>}
  </div>
  <div className="jpCards">{filters.map(([id,label,pred])=><button key={id} type="button" aria-pressed={group===id} onClick={()=>{setGroup(id);setStage('');setQuery('')}}>
   <span>{label}</span><b>{commercial.filter(pred).length}</b></button>)}</div>
  <div className="jpGoal"><span>Meta do piloto · {commercial.length} de 10 clínicas</span><progress aria-label="Clínicas no piloto" max="10" value={Math.min(10,commercial.length)}/><span>Consulta em {checked} · Brasília</span></div>
  <div className="jpBox">
   <div className="jpTools"><h2>Funil comercial <small>({visible.length})</small></h2>
   <label><Search size={16}/><input aria-label="Buscar clínica" placeholder="Buscar clínica" value={query} onChange={e=>setQuery(e.target.value)}/></label>
   <select aria-label="Filtrar etapa" value={stage} onChange={e=>setStage(e.target.value)}><option value="">Todas as etapas</option>
   {(Object.keys(steps) as Kind[]).filter(k=>k!=='qa').map(k=><option key={k} value={k}>{steps[k][0]}</option>)}</select></div>
   <div className="jpGrid jpHead"><span>Clínica</span><span>Etapa</span><span>Último contato</span><span>Próxima ação</span></div>
   {!visible.length&&<p className="jpEmpty">{commercial.length?'Nenhuma clínica com esses filtros.':'Nenhuma clínica registrada no piloto.'} <button onClick={()=>{setGroup('all');setQuery('');setStage('')}}>Limpar filtros</button></p>}
   {visible.map(r=><details key={r.prospect}><summary className="jpGrid">
    <strong>{r.clinic}</strong><span><b className={'jpBadge '+(r.blocked?'stop':r.needs?'needs':r.kind==='won'?'won':'')}>{steps[r.kind][0]}</b></span>
    <span className="jpTime">{r.contact?stamp(r.contact.occurred_at):'Sem contato'}</span>
    <span className="jpAction">{steps[r.kind][1]}{r.next_at&&<small>{r.next_at<today?'Em atraso · ':r.next_at===today?'Hoje · ':''}{date(r.next_at)}</small>}</span><ChevronDown size={16}/></summary>
    <div className="jpHistory"><b>Histórico da clínica</b>{r.history.map((e,i)=><p key={i}>{stamp(e.occurred_at)} · {e.source.toUpperCase()} <ArrowRight size={13}/> {e.kind==='sent'?'Abordagem enviada':steps[e.kind][0]}</p>)}</div></details>)}
  </div>
  <p className="jpNote">Somente registros do piloto. A consulta mostra o horário de leitura do painel, não de sincronização do Gmail. Os indicadores podem se sobrepor. Envio registrado não comprova entrega. O botão Atualizar consulta o MeuLocal. Nenhuma mensagem sai deste painel.</p>
  {rows.filter(r=>r.kind==='qa').map(r=><div key={r.prospect} className="jpQA"><FlaskConical size={18}/><div><strong>{r.clinic} · Homologação</strong><p>{steps.qa[1]} · Fora do funil comercial</p></div></div>)}
  </>}
 </div>
}
