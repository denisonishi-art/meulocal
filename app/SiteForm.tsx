'use client';
import {useState,type FormEvent} from 'react';
import {ArrowRight} from 'lucide-react';
import styles from './monitor.module.css';

export default function SiteForm(){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(busy)return;
  setBusy(true);setError('');
  const input=Object.fromEntries(new FormData(event.currentTarget));
  try{
   const r=await fetch('/api/site-request',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({...input,consent:true}),signal:AbortSignal.timeout(48000)});
   const data=await r.json();
   if(!r.ok&&data.error){setError(data.error);return}
   if(!r.ok)throw Error();
   if(!data.received)throw Error();
   setNotice('Pedido recebido. Vamos revisar seu site e enviar a análise por e-mail. Nenhuma assinatura foi iniciada.');
  }catch{setError('Não foi possível confirmar o pedido. Tente novamente.')}
  finally{setBusy(false)}
 }
 if(notice)return <p role="status">{notice}</p>;
 return <form className={styles.form} onSubmit={submit} aria-label="Diagnóstico gratuito">
  <label>Site da empresa<input name="site" placeholder="suaempresa.com.br" inputMode="url" required maxLength={500}/></label>
  <label>Seu nome<input name="name" autoComplete="name" required maxLength={120}/></label>
  <label>E-mail<input name="email" type="email" autoComplete="email" required maxLength={254}/></label>
  <label className={styles.consent}><input type="checkbox" required/><span>Autorizo a análise do site e o envio do diagnóstico por e-mail. <a href="/privacidade">Privacidade</a> · <a href="/termos">Termos</a></span></label>
  {error&&<small role="alert">{error}</small>}
  <button className={styles.start} disabled={busy}>{busy?'Aguarde…':'Solicitar análise gratuita'} <ArrowRight size={17}/></button>
 </form>
}
