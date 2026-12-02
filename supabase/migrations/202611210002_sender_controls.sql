-- Additive upgrade: existing clips remain readable without sender controls.
begin;
alter table public.clips add column if not exists delete_token_hash text
 check (delete_token_hash ~ '^[a-f0-9]{64}$');
create unique index if not exists clips_delete_token on public.clips(delete_token_hash);
alter table public.rate_limit_buckets drop constraint if exists rate_limit_buckets_action_check;
alter table public.rate_limit_buckets add constraint rate_limit_buckets_action_check
 check (action in ('create','retrieve','delete'));

create or replace function public.consume_rate_limit(p_action text,p_subject_hash text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_now timestamptz := clock_timestamp(); v_window timestamptz; v_attempts integer; v_limit integer;
begin
 if p_action not in ('create','retrieve','delete') then raise exception 'Invalid action'; end if;
 v_limit := case when p_action='retrieve' then 60 else 20 end;
 v_window := date_trunc('minute',v_now);
 insert into public.rate_limit_buckets(subject_hash,action,window_start,attempts,expires_at)
 values(p_subject_hash,p_action,v_window,1,v_window+interval '11 minutes')
 on conflict(subject_hash,action,window_start) do update set attempts=least(public.rate_limit_buckets.attempts+1,1000000)
 returning attempts into v_attempts;
 return jsonb_build_object('allowed',v_attempts<=v_limit,'retry_after',greatest(1,ceil(extract(epoch from v_window+interval '1 minute'-v_now))::integer));
end; $$;

create or replace function public.create_clip(p_row jsonb,p_ttl integer)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_now timestamptz:=clock_timestamp(); v_expiry timestamptz;
begin
 if p_ttl not in (300,3600,86400) then raise exception 'Invalid expiry'; end if;
 v_expiry:=v_now+make_interval(secs=>p_ttl);
 delete from public.clips where code_hash=p_row->>'code_hash' and expires_at<=clock_timestamp();
 insert into public.clips(code_hash,ciphertext,nonce,auth_tag,key_id,crypto_version,kind,language,content_bytes,one_time,created_at,expires_at,delete_token_hash)
 values(p_row->>'code_hash',p_row->>'ciphertext',p_row->>'nonce',p_row->>'auth_tag',p_row->>'key_id',(p_row->>'crypto_version')::smallint,p_row->>'kind',p_row->>'language',(p_row->>'content_bytes')::integer,(p_row->>'one_time')::boolean,v_now,v_expiry,p_row->>'delete_token_hash');
 return jsonb_build_object('expires_at',v_expiry);
end; $$;

create or replace function public.retrieve_clip(p_code_hash text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_row public.clips;
begin
 select * into v_row from public.clips where code_hash=p_code_hash for update;
 if not found then return null; end if;
 if v_row.expires_at<=clock_timestamp() then delete from public.clips where id=v_row.id; return null; end if;
 if v_row.one_time then delete from public.clips where id=v_row.id; end if;
 return to_jsonb(v_row)-'id'-'created_at'-'delete_token_hash';
end; $$;

create or replace function public.delete_clip(p_delete_token_hash text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 delete from public.clips where delete_token_hash=p_delete_token_hash and expires_at>clock_timestamp();
 return found;
end; $$;
revoke all on function public.consume_rate_limit(text,text),public.create_clip(jsonb,integer),public.retrieve_clip(text),public.delete_clip(text) from public,anon,authenticated;
grant execute on function public.consume_rate_limit(text,text),public.create_clip(jsonb,integer),public.retrieve_clip(text),public.delete_clip(text) to service_role;
commit;
