import {NextResponse} from 'next/server';
import {createClient} from '@supabase/supabase-js';
import {isAdminRequest} from '@/lib/admin-auth';

export const dynamic='force-dynamic';
const json=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
export async function GET(req:Request){
 if(!await isAdminRequest(req))return json({error:'Sessão expirada.'},401);
 try{
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL||process.env.SUPABASE_URL;
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url||!key)throw Error();
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,count,error}=await db.from('jarvis_seo_events')
   .select('prospect,clinic,kind,occurred_at,source,next_at',{count:'exact'})
   .order('occurred_at',{ascending:false}).order('event_key').limit(1000).abortSignal(AbortSignal.timeout(7000));
  // Never infer sales eligibility from a partial history.
  if(error||!data||count!==data.length)throw Error();
  const requests=await db.from('site_diagnostics').select('id,site,name,email,consent_at,state')
   .order('consent_at',{ascending:false}).limit(100).abortSignal(AbortSignal.timeout(5000))
   .then(r=>r.error?null:r.data,()=>null);
  return json({events:data,requests,checked:new Date().toISOString()});
 }catch{return json({error:'Histórico indisponível ou incompleto. Tente atualizar.'},503)}
}
