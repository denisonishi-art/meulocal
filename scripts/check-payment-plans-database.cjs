// Actual migration SQL over isolated PGlite fixtures. No Asaas/Auth/network operations.
const {PGlite}=require('@electric-sql/pglite'),{citext}=require('@electric-sql/pglite/contrib/citext'),fs=require('node:fs'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const read=n=>fs.readFileSync('supabase/migrations/'+n,'utf8');
function table(file,name){const s=read(file),a=s.indexOf('create table if not exists '+name+' (');return s.slice(a,s.indexOf('\n);',a)+3)}
(async()=>{const db=new PGlite({extensions:{citext}});const sql=(s,a=[])=>db.query(s,a),v=async(s,a=[])=>(await sql(s,a)).rows[0]?.v;let count=0;async function check(name,fn){await fn();console.log('PASS '+name);count++}
try{
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key,email text);create extension citext;${['businesses','leads','outreach_events','automation_enrollments'].map(n=>table('20260828_001_core.sql',n)).join('\n')}${['customer_accounts','payment_checkouts','payment_events','ghl_events'].map(n=>table('20260917_001_customer_access_and_platform.sql',n)).join('\n')}alter table leads add column ghl_contact_id text,add column ghl_location_id text,add column opt_out_at timestamptz,add column last_reply_at timestamptz;alter table outreach_events add column conversation_id text;create table customer_contacts(id uuid primary key,ghl_contact_id text,ghl_location_id text);`);
 for(const file of ['20261015_opendots_durable_handoffs.sql','20261015_003_payment_activation_recovery.sql','20261015_004_payment_event_processing.sql','20261015_005_checkout_creation_recovery.sql','20261016185642_payment_plan_catalog.sql'])await db.exec(read(file));
 async function fixture(){const b=randomUUID(),l=randomUUID(),u=randomUUID(),email=u+'@example.invalid';await sql("insert into businesses(id,name) values($1,'Synthetic billing')",[b]);await sql('insert into leads(id,business_id,email) values($1,$2,$3)',[l,b,email]);await sql('insert into auth.users values($1,$2)',[u,email]);return {b,l,u,email}}
 const reserve=(f,plan)=>v("select reserve_plan_checkout($1,$2,'Synthetic',$3,null,$4) v",[f.b,f.l,f.email,plan]);
 async function event(f,{amount=18900,link=null,ref=null,checkout=null,subscription=null}={}){return v('select receive_asaas_event($1::jsonb) v',[JSON.stringify({eventId:randomUUID(),eventType:'PAYMENT_CONFIRMED',paymentId:randomUUID(),amountCents:amount,status:'CONFIRMED',payerEmail:f.email,paymentLink:link,externalReference:ref,checkoutId:checkout,subscriptionId:subscription})])}
 const resolve=(e,f,link='lay9mi0r83n79lzn')=>v('select resolve_payment_checkout($1,$2,$3) v',[e.id,link,f.email]);
 await check('approved prices and exact Asaas IDs start disabled',async()=>{const r=(await sql('select * from payment_plan_catalog order by amount_cents')).rows;assert.deepEqual(r.map(p=>[p.id,p.amount_cents,p.checkout_enabled]),[['essencial',18900,false],['inteligencia',28900,false],['legacy_397',39700,false]]);assert.equal(r[0].payment_link_id,'hkztixnoy3z2jxn0');assert.equal(r[1].payment_link_id,'71k8chmbik8gy1ph')});
 const cutover=read('20261225200000_seo_geo_price.sql');
 await check('SEO/GEO accepts 497 only on the original monthly link and leaves legacy untouched',async()=>{
  await db.exec('begin');
  try{
   await db.exec(cutover);
   const f=await fixture(),link='hkztixnoy3z2jxn0';
   const old=await event(f,{amount:18900,link});
   await assert.rejects(()=>resolve(old,f,link),/payment_amount_unverified/);
  }finally{await db.exec('rollback')}
  await db.exec('begin');
  try{
   await db.exec(cutover);
   const f=await fixture(),link='hkztixnoy3z2jxn0';
   const e=await event(f,{amount:49700,link,subscription:'seo-test'});
   const r=await resolve(e,f,link);
   assert.equal(await v("select amount_cents v from payment_checkouts where id=$1",[r.checkoutId]),49700);
   assert.equal(await v("select amount_cents v from payment_plan_catalog where id='legacy_397'"),39700);
   const j=await v('select claim_payment_activation($1,$2,$3) v',[e.id,r.checkoutId,link]);
   await sql("select complete_payment_activation($1,$2,$3,'linked')",[e.id,j.lease,f.u]);
   assert.equal(await v("select plan_id v from customer_accounts where business_id=$1",[f.b]),'essencial');
  }finally{await db.exec('rollback')}
 });
 const disabled=await fixture();await check('disabled and unknown plans create no account or financial intent',async()=>{await assert.rejects(()=>reserve(disabled,'essencial'),/payment_plan_not_released/);await assert.rejects(()=>reserve(disabled,'unknown'),/payment_plan_invalid/);assert.equal(Number(await v('select count(*) v from customer_accounts')),0)});
 // Fixture-only release. Production migration keeps all purchases false.
 await sql("update payment_plan_catalog set checkout_enabled=true where id in ('essencial','inteligencia')");
 const a=await fixture();let first;
 await check('Essential reserves 18900 and records immutable plan',async()=>{first=await reserve(a,'essencial');assert.equal(first.state,'create');assert.equal(first.amountCents,18900);const c=(await sql('select * from payment_checkouts where id=$1',[first.checkoutId])).rows[0];assert.equal(c.plan_id,'essencial');assert.equal(c.amount_cents,18900);assert.equal(c.billing_type,'CREDIT_CARD')});
 await check('same-plan retry reuses intent while cross-plan retry rolls back',async()=>{assert.equal((await reserve(a,'essencial')).state,'reconcile');await assert.rejects(()=>reserve(a,'inteligencia'),/payment_checkout_plan_conflict/);assert.equal(Number(await v('select count(*) v from payment_checkouts where business_id=$1',[a.b])),1)});
 await check('ready checkout is returned only for its original plan',async()=>{await sql("select finish_payment_checkout($1,$2,'synthetic-essential-checkout')",[first.checkoutId,first.lease]);assert.equal((await reserve(a,'essencial')).state,'ready');await assert.rejects(()=>reserve(a,'inteligencia'),/payment_checkout_plan_conflict/)});
 await check('wrong amount cannot confirm Essential payment',async()=>{const e=await event(a,{amount:28900,ref:first.reference});await assert.rejects(()=>resolve(e,a),/payment_amount_unverified/);assert.equal(await v('select payment_status v from customer_accounts where business_id=$1',[a.b]),'pending')});
 await check('cross-plan shared link cannot override a reserved checkout',async()=>{const e=await event(a,{amount:18900,ref:first.reference,link:'71k8chmbik8gy1ph'});await assert.rejects(()=>resolve(e,a,'71k8chmbik8gy1ph'),/payment_checkout_plan_conflict/)});
 await check('Essential payment persists plan on account and OpenDots lifecycle',async()=>{const e=await event(a,{ref:first.reference});const r=await resolve(e,a),job=await v('select claim_payment_activation($1,$2) v',[e.id,r.checkoutId]);await sql("select complete_payment_activation($1,$2,$3,'linked')",[e.id,job.lease,a.u]);assert.equal(await v('select plan_id v from customer_accounts where business_id=$1',[a.b]),'essencial');const receipt=await v("select payload v from opendots_handoffs where business_id=$1 and kind='meulocal.customer.lifecycle'",[a.b]);assert.equal(receipt.planId,'essencial');assert.equal(receipt.amountCents,18900);assert.equal(receipt.permissions.autoReply,false);assert.equal((await v('select claim_payment_activation($1,$2) v',[e.id,r.checkoutId])).state,'completed')});
 const b=await fixture();let intel;
 await check('Intelligence shared link resolves price, identity and plan',async()=>{intel=await event(b,{amount:28900,link:'71k8chmbik8gy1ph',subscription:'synthetic-sub-intelligence'});const r=await resolve(intel,b,'71k8chmbik8gy1ph');const c=(await sql('select * from payment_checkouts where id=$1',[r.checkoutId])).rows[0];assert.equal(c.plan_id,'inteligencia');assert.equal(c.amount_cents,28900);const j=await v('select claim_payment_activation($1,$2,$3) v',[intel.id,c.id,'71k8chmbik8gy1ph']);await sql("select complete_payment_activation($1,$2,$3,'linked')",[intel.id,j.lease,b.u]);assert.equal(await v('select plan_id v from customer_accounts where business_id=$1',[b.b]),'inteligencia')});
 await check('renewal uses saved subscription and never downgrades to legacy',async()=>{const e=await event(b,{amount:28900,subscription:'synthetic-sub-intelligence'});const r=await resolve(e,b);assert.equal(await v('select plan_id v from payment_checkouts where id=$1',[r.checkoutId]),'inteligencia');assert.equal(Number(await v('select count(*) v from payment_checkouts where business_id=$1',[b.b])),1)});
 await check('wrong price on a new shared link leaves no account',async()=>{const f=await fixture(),e=await event(f,{amount:18900,link:'71k8chmbik8gy1ph'});await assert.rejects(()=>resolve(e,f,'71k8chmbik8gy1ph'),/payment_amount_unverified/);assert.equal(Number(await v('select count(*) v from customer_accounts where business_id=$1',[f.b])),0)});
 await check('unknown shared link is ignored and ambiguous payer is refused',async()=>{const f=await fixture(),e=await event(f,{link:'unknown'});assert.equal((await resolve(e,f)).ignored,true);await sql('insert into leads(business_id,email) values($1,$2)',[f.b,f.email]);const duplicate=await event(f,{link:'hkztixnoy3z2jxn0'});await assert.rejects(()=>resolve(duplicate,f,'hkztixnoy3z2jxn0'),/payment_payer_business_ambiguous/)});
 await check('legacy 397 shared link stays compatible',async()=>{const f=await fixture(),e=await event(f,{amount:39700,link:'lay9mi0r83n79lzn'}),r=await resolve(e,f);assert.equal(await v('select plan_id v from payment_checkouts where id=$1',[r.checkoutId]),'legacy_397')});
 await check('existing subscription blocks a second unanchored purchase',async()=>{const e=await event(b,{amount:18900,link:'hkztixnoy3z2jxn0'});await assert.rejects(()=>resolve(e,b,'hkztixnoy3z2jxn0'),/payment_existing_contract/)});
 await check('new reservation RPC and catalog stay service-only',async()=>{for(const role of ['anon','authenticated']){assert.equal(await v(`select has_function_privilege('${role}','reserve_plan_checkout(uuid,uuid,text,text,text,text)','EXECUTE') v`),false);assert.equal(await v(`select has_table_privilege('${role}','payment_plan_catalog','SELECT') v`),false)}});
 await check('existing checkouts stop price migration',async()=>{await assert.rejects(()=>db.exec(cutover),/existing_essential_contract_review_required/)});
 console.log(JSON.stringify({status:'PASS',cases:count,remoteCalls:0,realCharges:0,realInvites:0}));
}finally{await db.close()}})().catch(e=>{console.error(e);process.exitCode=1});
