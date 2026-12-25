// node --test scripts/check-site-diagnostics.cjs — in-memory PostgreSQL, no live credentials.
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const ts=require('typescript');
const {PGlite}=require('@electric-sql/pglite');
const {createClient}=require('@supabase/supabase-js');
const db=new PGlite();
const sql=file=>fs.readFileSync('supabase/migrations/'+file,'utf8');
const env={NEXT_PUBLIC_SUPABASE_URL:'https://synthetic.invalid',SUPABASE_SERVICE_ROLE_KEY:'fake',RATE_LIMIT_SALT:'qa'};
const calls=[];

function load(file,modules={}){
  const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
  }).outputText;
  const exports={};
  vm.runInNewContext('(function(require,exports){'+js+'\n})',
    {URL,Request,Response,process:{env}})(id=>modules[id]??require(id),exports);
  return exports;
}

// Keep the real Supabase client. Translate only its expected PostgREST write to local SQL.
async function localFetch(url,options){
  const {pathname,searchParams}=new URL(url);
  calls.push(pathname);
  if(pathname.startsWith('/rest/v1/rpc/'))return Response.json({code:'PGRST202'},{status:404});
  assert.equal(pathname,'/rest/v1/site_diagnostics');
  assert.equal(options.method,'POST');
  assert.equal(searchParams.get('on_conflict'),'site,email');
  assert.match(new Headers(options.headers).get('prefer'),/resolution=ignore-duplicates/);
  const {site,name,email,rate_key}=JSON.parse(options.body);
  assert.match(rate_key,/^[a-f0-9]{64}$/);
  try{
    await db.query('insert into public.site_diagnostics(site,name,email,rate_key) values($1,$2,$3,$4) on conflict(site,email) do nothing',
      [site,name,email,rate_key]);
    return new Response(null,{status:201});
  }catch(e){
    return Response.json({code:e.code,message:e.message},{status:e.code==='PT429'?429:500});
  }
}
const client={'@supabase/supabase-js':{
  createClient:(url,key,options)=>createClient(url,key,{...options,global:{fetch:localFetch}})
}};
const intake=load('lib/site-intake.ts');
const limiter=load('lib/rate-limit.ts',client);
const {POST}=load('app/api/site-request/route.ts',{...client,
  '@/lib/site-intake':intake,'@/lib/rate-limit':limiter
});
const submit=(site,ip,overrides={})=>POST(new Request('https://synthetic.invalid/api/site-request',{
  method:'POST',headers:{'content-type':'application/json','x-forwarded-for':ip},
  body:JSON.stringify({name:'QA',email:'QA@example.org',site,consent:true,...overrides})
}));
const rows=async(text,params)=>(await db.query(text,params)).rows;
before(async()=>{
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
  await db.exec(sql('20261225190000_site_diagnostics.sql'));
  await db.exec("insert into public.site_diagnostics(site,name,email) values ('https://old.example.org','Old','old@example.org')");
  await db.exec(sql('20261225220000_site_diagnostics_intake.sql'));
  await db.exec('set role service_role');
});
after(async()=>db.close());

test('migration preserves existing rows, restricts counters and keeps RLS',async()=>{
  assert.deepEqual(await rows("select name,state from site_diagnostics where site='https://old.example.org'"),
    [{name:'Old',state:'pending'}]);
  for(const role of ['anon','authenticated','service_role']){
    const [acl]=await rows(`select has_table_privilege($1,'public.site_diagnostic_limits','SELECT,INSERT,UPDATE,DELETE') as counters,
      has_table_privilege($1,'public.site_diagnostics','INSERT') as intake`,[role]);
    assert.deepEqual(acl,{counters:false,intake:role==='service_role'});
  }
  assert.equal((await rows("select relname from pg_class where relname in ('site_diagnostic_limits','site_diagnostics') and relrowsecurity")).length,2);
});
test('canonical root, path case, escaped slash, HTTPS, no query or fragment',()=>{
  const normalize=intake.normalizeSite;
  assert.equal(normalize(' EXAMPLE.org/?utm=a#x '),'https://example.org');
  assert.equal(normalize('http://Example.org/Loja/A%2FB/?token=secret#x'),'https://example.org/Loja/A%2FB/');
  assert.equal(normalize('example.org/são paulo'),'https://example.org/s%C3%A3o%20paulo');
});
test('unavailable RPC cannot block requests or merge different sites using one email',async()=>{
  const start=calls.length;
  const a='https://sites.google.com/view/clinica-a',b='https://sites.google.com/view/clinica-b';
  for(const site of [a,b,a+'?utm_source=abc#x']){
    const r=await submit(site,'192.0.2.1');
    assert.equal(r.status,200);
    assert.deepEqual(await r.json(),{received:true});
  }
  assert.deepEqual(calls.slice(start),Array(3).fill('/rest/v1/site_diagnostics'));
  assert.deepEqual(await rows("select site,rate_key from site_diagnostics where email='qa@example.org' order by site"),
    [{site:a,rate_key:null},{site:b,rate_key:null}]);
});
test('invalid input, overlong encoded paths and missing consent never reach the database',async()=>{
  const before=calls.length;
  for(const site of ['localhost','127.0.0.1/a','https://user:pass@example.org','example.org:8080',
    'ftp://example.org/a','x.internal/a','example.org/'+'a'.repeat(489),'example.org/'+'é'.repeat(250)]){
    assert.equal((await submit(site,'192.0.2.2')).status,400);
  }
  assert.equal((await submit('example.org','192.0.2.2',{consent:false})).status,400);
  assert.equal(calls.length,before);
});
test('500 characters and encoded URLs up to 1500 bytes survive storage',async()=>{
  for(const site of ['example.org/'+'a'.repeat(488),'example.org/'+'é'.repeat(246)+'abcd']){
    const normalized=intake.normalizeSite(site);
    assert.equal(normalized.length,site.length===500?508:1500);
    assert.equal((await submit(site,'192.0.2.3')).status,200);
    assert.equal((await rows('select site from site_diagnostics where site=$1',[normalized])).length,1);
  }
  await assert.rejects(db.query("insert into site_diagnostics(site,name,email) values ($1,'QA','qa@example.org')",
    ['https://example.org/'+'a'.repeat(1481)]),{code:'23514'});
});
test('duplicates consume quota, sixth attempt returns 429, second IP remains independent',async()=>{
  for(let i=0;i<5;i++)assert.equal((await submit('example.org/dup','192.0.2.4')).status,200);
  const result=await submit('example.org/blocked','192.0.2.4',{rate_key:'d'.repeat(64)});
  assert.equal(result.status,429);
  assert.ok((await result.json()).error);
  assert.equal((await rows("select site from site_diagnostics where site='https://example.org/blocked'")).length,0);
  assert.equal((await submit('example.org/blocked','192.0.2.5')).status,200);
});
test('rolling window releases expired attempts and prunes old counters',async()=>{
  const ip='192.0.2.7';
  const key=limiter.rateLimitKey(new Request('https://synthetic.invalid',{headers:{'x-forwarded-for':ip}}));
  await db.exec('reset role');
  await db.query(`insert into site_diagnostic_limits values
    ($1,array[now()-interval '61 seconds',now(),now(),now(),now()],now()),
    ('old',array[now()-interval '2 hours'],now()-interval '2 hours')`,[key]);
  await db.exec('set role service_role');
  assert.equal((await submit('example.org/again',ip)).status,200);
  assert.equal((await submit('example.org/again',ip)).status,429);
  await db.exec('reset role');
  assert.deepEqual(await rows("select key_hash from site_diagnostic_limits where key_hash='old'"),[]);
  await db.exec('set role service_role');
});
test('real storage errors give 503 without falsely acknowledging a request',async()=>{
  await db.exec('reset role; revoke insert on site_diagnostics from service_role; set role service_role;');
  try{
    const r=await submit('example.org/unavailable','192.0.2.6');
    assert.equal(r.status,503);
    assert.equal((await r.json()).received,undefined);
  }finally{await db.exec('reset role; grant insert on site_diagnostics to service_role; set role service_role;')}
});

test('legacy writes share a bounded quota and malformed keys are rejected',async()=>{
  for(let i=0;i<5;i++){
    await db.query("insert into site_diagnostics(site,name,email) values ($1,'QA','qa@example.org')",
      ['https://example.org/legacy/'+i]);
  }
  await assert.rejects(db.query("insert into site_diagnostics(site,name,email) values ('https://example.org/six','QA','qa@example.org')"),
    {code:'PT429'});
  await assert.rejects(db.query("insert into site_diagnostics(site,name,email,rate_key) values ('https://example.org/bad','QA','qa@example.org','bad')"),
    {code:'22023'});
});
test('existing RPC callers keep their bucket, hash, limit and window',async()=>{
  const request=new Request('https://synthetic.invalid',{headers:{'x-forwarded-for':'192.0.2.8, 192.0.2.9'}});
  const original=load('lib/rate-limit.ts',{'@supabase/supabase-js':{createClient:()=>({
    rpc:async(name,args)=>{
      assert.equal(name,'consume_api_rate_limit');
      assert.equal(args.p_bucket,'lead_submit');
      assert.equal(args.p_limit,8);
      assert.equal(args.p_window_seconds,60);
      assert.equal(args.p_key_hash,require('node:crypto').createHash('sha256').update('qa:192.0.2.8').digest('hex'));
      return {data:[{allowed:false,remaining:0}]};
    }
  })}});
  const rate=await original.consumeRateLimit(request,'lead_submit',8,60);
  assert.equal(rate.mode,'enforced');
  assert.equal(rate.allowed,false);
});
