import {createClient} from '@supabase/supabase-js';
import {rateLimitKey} from '@/lib/rate-limit';
import {normalizeSite} from '@/lib/site-intake';

export async function POST(req:Request){
 const fail=(error:string,status:number)=>Response.json({error},{status});
 const invalid=()=>fail('Confira o endereço do site, nome, e-mail e autorização.',400);
 if(!req.headers.get('content-type')?.includes('application/json'))return invalid();
 try{
  const raw=await req.text();
  if(raw.length>4096)return invalid();
  const input=JSON.parse(raw);
  if(typeof input?.name!=='string'||typeof input?.email!=='string')return invalid();
  const site=normalizeSite(input.site),name=input.name.trim(),email=input.email.trim().toLowerCase();
  if(!site||!name||name.length>120||!email||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||input.consent!==true)return invalid();
  // The BEFORE INSERT trigger consumes the quota, including duplicate attempts.
  const rate_key=rateLimitKey(req);
  const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY!,{auth:{persistSession:false}});
  const {error}=await db.from('site_diagnostics').upsert({site,name,email,rate_key},{onConflict:'site,email',ignoreDuplicates:true});
  if(error?.code==='PT429')return fail('Aguarde um minuto antes de tentar novamente.',429);
  if(error)throw error;
  return Response.json({received:true});
 }catch(e){if(e instanceof SyntaxError)return invalid();
  return fail('Diagnóstico temporariamente indisponível. Tente novamente mais tarde.',503)}
}
