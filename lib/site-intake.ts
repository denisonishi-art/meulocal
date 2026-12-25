export function normalizeSite(raw:unknown){
 if(typeof raw!=='string'||raw.length>500)return null;
 try{
  const value=raw.trim();
  const url=new URL(/^https?:\/\//i.test(value)?value:'https://'+value);
  if(url.username||url.password||url.port||url.hostname.length>253||
   !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(url.hostname)||
   /\.(local|internal|localhost|test|invalid|lan|home|onion)$/.test(url.hostname))return null;
  // Shared hosts identify each business by its path. Omit query and fragment.
  const site='https://'+url.hostname+(url.pathname==='/'?'':url.pathname);
  // URL serializes non-ASCII characters as percent escapes. Match the database cap.
  return site.length<=1500?site:null;
 }catch{return null}
}
