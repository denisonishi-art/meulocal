-- Coordinate with the Asaas link cutover. Never reprice an existing checkout.
do $$
begin
 lock table public.payment_checkouts, public.customer_accounts in share row exclusive mode;
 if exists(select from public.payment_checkouts where plan_id='essencial')
 or exists(select from public.customer_accounts where plan_id='essencial' and payment_status='active')
 then raise exception 'existing_essential_contract_review_required';end if;
 update public.payment_plan_catalog
 set name='Monitoramento SEO e GEO',amount_cents=49700
 where id='essencial' and amount_cents=18900 and cycle='MONTHLY'
 and payment_link_id='hkztixnoy3z2jxn0';
 if not found then raise exception 'unexpected_essential_catalog';end if;
end $$;
