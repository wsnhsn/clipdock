-- Shared by Supabase PostgreSQL and explicit local PGlite development.
begin;
create table public.clips (
 id uuid primary key default gen_random_uuid(),
 code_hash text not null unique check (code_hash ~ '^[a-f0-9]{64}$'),
 ciphertext text not null, nonce text not null check (octet_length(decode(nonce,'base64'))=12),
 auth_tag text not null check (octet_length(decode(auth_tag,'base64'))=16),
 key_id text not null, crypto_version smallint not null check (crypto_version=1),
 kind text not null check (kind in ('text','url','code')),
 language text,
 content_bytes integer not null check (content_bytes between 1 and 65536),
 one_time boolean not null default true,
 created_at timestamptz not null default clock_timestamp(), expires_at timestamptz not null,
 check ((kind='code' and language is not null and language in ('plaintext','javascript','typescript','json','html','css','python','sql','bash')) or (kind<>'code' and language is null)),
 check (octet_length(decode(ciphertext,'base64'))=content_bytes),
 check (expires_at > created_at and expires_at <= created_at + interval '24 hours')
);
create index clips_expiry on public.clips(expires_at);
create table public.rate_limit_buckets (
 subject_hash text not null check (subject_hash ~ '^[a-f0-9]{64}$'),
 action text not null check (action in ('create','retrieve')),
 window_start timestamptz not null, attempts integer not null check(attempts>0),
 expires_at timestamptz not null,
 primary key(subject_hash,action,window_start)
);
create index rate_buckets_expiry on public.rate_limit_buckets(expires_at);
alter table public.clips enable row level security;
alter table public.rate_limit_buckets enable row level security;
revoke all on public.clips,public.rate_limit_buckets from public,anon,authenticated;
grant all on public.clips,public.rate_limit_buckets to service_role;
alter default privileges in schema public revoke execute on functions from public;

create function public.consume_rate_limit(p_action text,p_subject_hash text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_now timestamptz := clock_timestamp(); v_window timestamptz; v_attempts integer; v_limit integer;
begin
 if p_action not in ('create','retrieve') then raise exception 'Invalid action'; end if;
 v_limit := case when p_action='create' then 20 else 60 end;
 v_window := date_trunc('minute',v_now);
 insert into public.rate_limit_buckets(subject_hash,action,window_start,attempts,expires_at)
 values(p_subject_hash,p_action,v_window,1,v_window+interval '11 minutes')
 on conflict(subject_hash,action,window_start) do update set attempts=least(public.rate_limit_buckets.attempts+1,1000000)
 returning attempts into v_attempts;
 return jsonb_build_object('allowed',v_attempts<=v_limit,'retry_after',greatest(1,ceil(extract(epoch from v_window+interval '1 minute'-v_now))::integer));
end; $$;

create function public.create_clip(p_row jsonb,p_ttl integer)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_now timestamptz:=clock_timestamp(); v_expiry timestamptz;
begin
 if p_ttl not in (300,3600,86400) then raise exception 'Invalid expiry'; end if;
 v_expiry:=v_now+make_interval(secs=>p_ttl);
 delete from public.clips where code_hash=p_row->>'code_hash' and expires_at<=clock_timestamp();
 insert into public.clips(code_hash,ciphertext,nonce,auth_tag,key_id,crypto_version,kind,language,content_bytes,one_time,created_at,expires_at)
 values(p_row->>'code_hash',p_row->>'ciphertext',p_row->>'nonce',p_row->>'auth_tag',p_row->>'key_id',(p_row->>'crypto_version')::smallint,p_row->>'kind',p_row->>'language',(p_row->>'content_bytes')::integer,(p_row->>'one_time')::boolean,v_now,v_expiry);
 return jsonb_build_object('expires_at',v_expiry);
end; $$;

create function public.retrieve_clip(p_code_hash text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_row public.clips;
begin
 select * into v_row from public.clips where code_hash=p_code_hash for update;
 if not found then return null; end if;
 if v_row.expires_at<=clock_timestamp() then delete from public.clips where id=v_row.id; return null; end if;
 if v_row.one_time then delete from public.clips where id=v_row.id; end if;
 return to_jsonb(v_row)-'id'-'created_at';
end; $$;

create function public.cleanup_expired_clips()
returns void language plpgsql security invoker set search_path='' as $$
begin
 delete from public.clips where id in (select id from public.clips where expires_at<=clock_timestamp() limit 1000);
 delete from public.rate_limit_buckets where (subject_hash,action,window_start) in (select subject_hash,action,window_start from public.rate_limit_buckets where expires_at<=clock_timestamp() limit 1000);
end; $$;
revoke all on function public.consume_rate_limit(text,text), public.create_clip(jsonb,integer),public.retrieve_clip(text),public.cleanup_expired_clips() from public,anon,authenticated;
grant execute on function public.consume_rate_limit(text,text), public.create_clip(jsonb,integer),public.retrieve_clip(text),public.cleanup_expired_clips() to service_role;
commit;
