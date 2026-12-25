// One operator-approved site per invocation. Read no customer contact fields.
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {normalizeSite} from '../lib/site-intake.ts';

export async function review(id,site,update,run,save){
 if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)||!site||normalizeSite(site)!==site)throw Error('Pedido inválido');
 await update(id,site,'pending',{state:'running'});
 let hash;
 try{
  const pdf=await run(site);
  if(!Buffer.isBuffer(pdf)||pdf.length<1024||pdf.length>8_000_000||pdf.subarray(0,5).toString()!=='%PDF-'||!pdf.subarray(-1024).includes('%%EOF'))throw Error('PDF inválido');
  hash=createHash('sha256').update(pdf).digest('hex');
  await save(id,pdf);
 }catch(e){await update(id,site,'running',{state:'failed'});throw e}
 await update(id,site,'running',{state:'review',pdf_sha256:hash});
}
async function transition(id,site,state,body){
 const key=process.env.MEULOCAL_SERVICE_ROLE_KEY,base=process.env.MEULOCAL_SUPABASE_URL;
 if(!key||!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(base))throw Error('Configuração ausente');
 const q=new URLSearchParams({select:'id',id:'eq.'+id,site:'eq.'+site,state:'eq.'+state,consent_at:'not.is.null'});
 const res=await fetch(base+'/rest/v1/site_diagnostics?'+q,{method:'PATCH',redirect:'error',signal:AbortSignal.timeout(10000),
  headers:{apikey:key,Authorization:'Bearer '+key,Prefer:'return=representation','Content-Type':'application/json'},body:JSON.stringify(body)});
 if(!res.ok||(await res.json())[0]?.id!==id)throw Error('Confira pedido, domínio e etapa');
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const [flag,id,site]=process.argv.slice(2);
 if(flag!=='--review'||!process.env.RCIA_ROOT||!process.env.REVIEW_DIR)throw Error('Use --review PROTOCOLO https://dominio com RCIA_ROOT e REVIEW_DIR');
 process.umask(0o077);
 const {hermes}=await import(pathToFileURL(resolve(process.env.RCIA_ROOT,'scripts/seo-hermes.mjs')).href);
 await review(id,site,transition,hermes,(key,pdf)=>writeFileSync(resolve(process.env.REVIEW_DIR,key+'.pdf'),pdf,{mode:0o600,flag:'wx'}));
 console.log('MeuLocal · aguardando revisão. Nenhum envio.');
}
