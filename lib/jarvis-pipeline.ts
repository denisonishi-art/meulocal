export const steps={
 selected:['Selecionada','Validar o canal e a abordagem'],
 approval:['Aprovação','Denis revisa a abordagem'],
 sent:['Aguardando resposta','Conferir retorno antes de propor acompanhamento'],
 reply:['Respondeu','Jarvis prepara resposta para aprovação'],
 accepted:['Aceite recebido','Confirmar escopo e preparar diagnóstico'],
 review:['Em revisão','Denis revisa o diagnóstico de Hermes e Atlas'],
 delivered:['Diagnóstico entregue','Acompanhar os achados, sem exigir reunião'],
 proposal:['Proposta','Acompanhar proposta de monitoramento'],
 won:['Cliente','Conferir acessos e iniciar acompanhamento'],
 failure:['Falha','Validar o canal antes de qualquer nova tentativa'],
 refused:['Recusou','Encerrar contato'],
 optout:['Descadastro','Bloqueado para contato'],
 qa:['Homologação','Validar Hermes Desktop em 09/01/2027'],
} as const;
export type Kind=keyof typeof steps;
export type Entry={prospect:string;clinic:string;kind:Kind;occurred_at:string;next_at:string|null;source:string};
export function pipeline(events:Entry[]){
 const byClinic=new Map<string,Entry[]>();
 for(const e of events){
   if(!Object.prototype.hasOwnProperty.call(steps,e.kind)||!Number.isFinite(Date.parse(e.occurred_at)))throw Error('Registro inválido');
   const group=byClinic.get(e.prospect)??[];
   group.push(e);byClinic.set(e.prospect,group);
 }
 return [...byClinic.values()].map(history=>{
   history.sort((a,b)=>Date.parse(b.occurred_at)-Date.parse(a.occurred_at));
   const last=history.find(e=>e.kind==='optout')??history.find(e=>e.kind==='refused')??history[0];
   const contact=history.find(e=>['sent','reply','accepted','delivered','proposal','refused','optout'].includes(e.kind));
   const blocked=['refused','optout'].includes(last.kind);
   const needs=['approval','reply','review','failure','accepted'].includes(last.kind);
   return {...last,history,contact,blocked,needs,next_at:blocked?null:last.next_at,
     sent:history.some(e=>e.kind==='sent'),answered:history.some(e=>['reply','accepted','refused'].includes(e.kind))};
 }).sort((a,b)=>Number(b.needs)-Number(a.needs)||Number(a.blocked)-Number(b.blocked)||
   (a.next_at||'9999').localeCompare(b.next_at||'9999')||a.clinic.localeCompare(b.clinic,'pt-BR'));
}
