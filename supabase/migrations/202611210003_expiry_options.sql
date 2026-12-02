-- Expiry options change to 10 minutes, 30 minutes and 1 hour.
begin;
create or replace function public.create_clip(p_row jsonb,p_ttl integer)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_now timestamptz:=clock_timestamp(); v_expiry timestamptz;
begin
 if p_ttl not in (600,1800,3600) then raise exception 'Invalid expiry'; end if;
 v_expiry:=v_now+make_interval(secs=>p_ttl);
 delete from public.clips where code_hash=p_row->>'code_hash' and expires_at<=clock_timestamp();
 insert into public.clips(code_hash,ciphertext,nonce,auth_tag,key_id,crypto_version,kind,language,content_bytes,one_time,created_at,expires_at,delete_token_hash)
 values(p_row->>'code_hash',p_row->>'ciphertext',p_row->>'nonce',p_row->>'auth_tag',p_row->>'key_id',(p_row->>'crypto_version')::smallint,p_row->>'kind',p_row->>'language',(p_row->>'content_bytes')::integer,(p_row->>'one_time')::boolean,v_now,v_expiry,p_row->>'delete_token_hash');
 return jsonb_build_object('expires_at',v_expiry);
end; $$;
revoke all on function public.create_clip(jsonb,integer) from public,anon,authenticated;
grant execute on function public.create_clip(jsonb,integer) to service_role;
commit;
