// Google Search totals include generative AI. Keep the scope separate and never add the two.
const valid=n=>Number.isSafeInteger(n)&&n>=0;
export function metrics(row){
 if(!row||!valid(row.clicks)||!valid(row.impressions)||row.clicks>row.impressions)throw Error('Métricas GSC inválidas');
 return {clicks:row.clicks,impressions:row.impressions};
}
export function localPath(site,url){
 const u=new URL(url);
 if(u.origin!==site||u.search||u.hash||u.username||u.password||u.pathname.startsWith('//'))throw Error('Página fora da propriedade');
 return u.pathname;
}
export async function searchAI(site,period,token,request){
 if(!token||period<'2026-06')return null; // May 2026 is incomplete.
 if(!/^20\d\d-(0[1-9]|1[0-2])$/.test(period)||!site.startsWith('https://')||new URL(site).origin!==site)throw Error('Escopo GSC inválido');
 const startDate=period+'-01',d=new Date(startDate);
 d.setUTCMonth(d.getUTCMonth()+1);
 const endDate=new Date(+d-86400000).toISOString().slice(0,10);
 const call=(scope,params={})=>request('https://www.googleapis.com/webmasters/v3/sites/'+encodeURIComponent(site+'/')+'/searchAnalytics/query',
  {Authorization:'Bearer '+token,'Content-Type':'application/json'},{startDate,endDate,type:'web',dataState:'final',scope,...params});
 const ai=(await call('generativeAi')).rows?.[0];
 if(!ai)return null;
 const totals=(await call('overall')).rows?.[0];
 if(!totals)return null;
 const pages=(await call('generativeAi',{dimensions:['page'],rowLimit:10})).rows??[];
 return {site,period,overall:metrics(totals),ai:metrics(ai),pages:pages.filter(r=>{
  try{localPath(site,r.keys[0]);return true}catch{return false}
 }).map(r=>({path:localPath(site,r.keys[0]),...metrics(r)}))};
}
