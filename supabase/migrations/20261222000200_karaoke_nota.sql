-- Karaokê da Taverna, etapa 3 (decisão 148): nota do robô, gostei/não gostei, veredito e ranking.
--
-- O celular que serve de ouvido do robô analisa a voz ali mesmo e manda só um número de 0 a 100: nenhum
-- áudio chega ao banco. As reações (aplauso, tomate...) passam pelo tempo real e também não são guardadas.

alter table public.karaoke_nights
  add column jokes boolean not null default true,
  -- Quem está servindo de ouvido do robô, e quando deu sinal pela última vez.
  add column ear_person_id uuid references public.people (id) on delete set null,
  add column ear_seen_at timestamptz;

alter table public.karaoke_entries
  add column robot_score integer check (robot_score between 0 and 100),
  add column verdict_until timestamptz,
  -- Modo tímido: sem tomates nesta música.
  add column shy boolean not null default false;
alter table public.karaoke_entries drop constraint karaoke_entries_status_check;
alter table public.karaoke_entries add constraint karaoke_entries_status_check
  check (status in ('fila', 'chamando', 'cantando', 'veredito', 'cantada', 'pulada', 'cancelada'));
drop index public.karaoke_entries_um_no_palco;
create unique index karaoke_entries_um_no_palco on public.karaoke_entries (night_id)
  where status in ('chamando', 'cantando', 'veredito');

create table public.karaoke_votes (
  entry_id uuid not null references public.karaoke_entries (id) on delete cascade,
  person_id uuid not null references public.people (id) on delete cascade,
  liked boolean not null,
  created_at timestamptz not null default now(),
  primary key (entry_id, person_id)
);
create index karaoke_votes_person_idx on public.karaoke_votes (person_id);
alter table public.karaoke_votes enable row level security;
revoke all on public.karaoke_votes from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Uso interno
-- ---------------------------------------------------------------------------

-- Nota da música, só depois do suspense: o robô dá de 0 a 100 e a galera soma ou tira até 15 pontos,
-- conforme a proporção dos votos. Sem ouvido do robô, não há nota.
create function public.karaoke_nota_json(e public.karaoke_entries)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'robo', e.robot_score, 'gostei', v.sim, 'nao_gostei', v.nao, 'ajuste', a.pontos,
    -- Sem o case, greatest(0, null) viraria nota zero.
    'final', case when e.robot_score is not null then least(100, greatest(0, e.robot_score + a.pontos)) end
  )
  from (
    select count(*) filter (where liked) as sim, count(*) filter (where not liked) as nao
    from public.karaoke_votes where entry_id = e.id
  ) v
  cross join lateral (
    select coalesce(round((v.sim - v.nao) * 15.0 / nullif(v.sim + v.nao, 0)), 0)::integer as pontos
  ) a
  where e.status = 'cantada' or (e.status = 'veredito' and e.verdict_until <= now() + interval '10 seconds');
$$;

-- Refeitas da migração 39 para conhecer o veredito.
create or replace function public.karaoke_fechar_noite(p_night uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  update public.karaoke_nights set status = 'encerrada', closed_at = now() where id = p_night and status = 'aberta';
  update public.karaoke_entries
  set status = case when status in ('cantando', 'veredito') then 'cantada' else 'cancelada' end, ended_at = coalesce(ended_at, now())
  where night_id = p_night and status in ('fila', 'chamando', 'cantando', 'veredito');
  update public.karaoke_tvs set revoked_at = now() where night_id = p_night and revoked_at is null;
end;
$$;

create or replace function public.karaoke_andar(p_night uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  n public.karaoke_nights;
  a public.karaoke_entries;
  v_primeira numeric;
  v_ultimo jsonb;
  v_proxima uuid;
begin
  select * into n from public.karaoke_nights where id = p_night and status = 'aberta' for update;
  if not found then return; end if;

  select * into a from public.karaoke_entries where night_id = p_night and status in ('chamando', 'cantando', 'veredito');
  if found and a.status = 'veredito' then
    if a.verdict_until > now() then return; end if;
    update public.karaoke_entries set status = 'cantada' where id = a.id;
  elsif found then
    if a.status = 'cantando' then return; end if;
    if a.starts_at is not null then
      if a.starts_at <= now() then
        update public.karaoke_entries set status = 'cantando', started_at = now() where id = a.id;
        update public.karaoke_nights set last_activity_at = now(), paused = false where id = p_night;
      end if;
      return;
    end if;
    if a.call_until > now() then return; end if;
    -- Ninguém respondeu: na primeira falta desce uma posição; na segunda, sai da fila.
    if a.misses >= 1 then
      update public.karaoke_entries set status = 'cancelada', misses = misses + 1, ended_at = now() where id = a.id;
    else
      select min(position) into v_primeira from public.karaoke_entries where night_id = p_night and status = 'fila';
      update public.karaoke_entries
      set status = 'fila', misses = misses + 1, call_until = null, position = coalesce(v_primeira + 0.5, position)
      where id = a.id;
      perform public.karaoke_renumerar(p_night);
    end if;
  end if;

  -- Rodízio: pula quem acabou de cantar, se houver outra pessoa esperando.
  if n.rotation then
    select singers -> 0 into v_ultimo from public.karaoke_entries
    where night_id = p_night and status = 'cantada' order by ended_at desc limit 1;
  end if;
  select id into v_proxima from public.karaoke_entries
  where night_id = p_night and status = 'fila' and not video_error
  order by (v_ultimo is not null and singers -> 0 = v_ultimo), position
  limit 1;
  if v_proxima is not null then
    update public.karaoke_entries
    set status = 'chamando', call_until = now() + interval '60 seconds', starts_at = null
    where id = v_proxima;
  end if;
end;
$$;

create or replace function public.karaoke_pedido_json(e public.karaoke_entries)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', e.id, 'video_id', e.video_id, 'titulo', e.title, 'canal_video', e.video_channel,
    'duracao', e.duration_seconds, 'status', e.status, 'pedido_por', e.requested_by,
    'faltas', e.misses, 'problema', e.video_error, 'timido', e.shy,
    'veredito_restante', case when e.status = 'veredito' then ceil(greatest(0, extract(epoch from e.verdict_until - now()))) end,
    'nota', public.karaoke_nota_json(e),
    'chamada_restante', case when e.call_until is not null then ceil(greatest(0, extract(epoch from e.call_until - now()))) end,
    'inicio_restante', case when e.starts_at is not null then ceil(greatest(0, extract(epoch from e.starts_at - now()))) end,
    'cantores', (
      select jsonb_agg(jsonb_build_object(
        'pessoa_id', p.id, 'nome', coalesce(p.name, s.value ->> 'nome'), 'avatar', p.avatar,
        'cor', p.avatar_color, 'epiteto', p.epithet, 'foto', p.avatar_path
      ) order by s.ordinality)
      from jsonb_array_elements(e.singers) with ordinality s
      left join public.people p on p.id = (s.value ->> 'pessoa_id')::uuid
    )
  );
$$;

create or replace function public.karaoke_noite_json(p_night uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', n.id, 'canal', n.channel, 'anfitriao_id', n.host_person_id,
    'anfitriao', (select name from public.people where id = n.host_person_id),
    'rodizio', n.rotation, 'zoeiras', n.jokes,
    'ouvido', case when n.ear_seen_at > now() - interval '25 seconds' then (select name from public.people where id = n.ear_person_id) end, 'pausada', n.paused, 'aberta', n.status = 'aberta',
    'tv_ligada', exists (
      select 1 from public.karaoke_tvs t
      where t.night_id = n.id and t.revoked_at is null and t.last_seen_at > now() - interval '30 seconds'
    ),
    'atual', (
      select public.karaoke_pedido_json(e) from public.karaoke_entries e
      where e.night_id = n.id and e.status in ('chamando', 'cantando', 'veredito')
    ),
    'fila', coalesce((
      select jsonb_agg(public.karaoke_pedido_json(e) order by e.position) from public.karaoke_entries e
      where e.night_id = n.id and e.status = 'fila'
    ), '[]'::jsonb),
    'cantadas', coalesce((
      select jsonb_agg(public.karaoke_pedido_json(e) order by e.ended_at desc) from public.karaoke_entries e
      where e.night_id = n.id and e.status = 'cantada'
    ), '[]'::jsonb)
  )
  from public.karaoke_nights n where n.id = p_night;
$$;

create or replace function public.karaoke_estado()
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_noite uuid;
  v jsonb;
begin
  if not public.is_approved() then
    perform public.raise_forbidden('Só membros aprovados usam o karaokê.');
  end if;
  v_noite := public.karaoke_noite_aberta();
  v := public.karaoke_noite_json(v_noite);
  if v is null then return null; end if;
  return v || jsonb_build_object('meu_voto', (
    select o.liked from public.karaoke_votes o join public.karaoke_entries e on e.id = o.entry_id
    where e.night_id = v_noite and e.status in ('cantando', 'veredito') and o.person_id = public.current_person_id()
  ));
end;
$$;

create or replace function public.karaoke_desconectar_tv()
returns void language plpgsql security definer set search_path = ''
as $$
declare
  n public.karaoke_nights := public.karaoke_exigir_noite();
begin
  if not public.karaoke_manda(n) then
    perform public.raise_forbidden('Só o anfitrião da noite ou o Mestre desconectam a TV.');
  end if;
  update public.karaoke_tvs set revoked_at = now() where night_id = n.id and revoked_at is null;
  update public.karaoke_entries set status = 'cantada' where night_id = n.id and status = 'veredito';
  -- A música que estava no palco volta para o começo da fila, à espera de outra TV.
  update public.karaoke_entries
  set status = 'fila', position = 0, call_until = null, starts_at = null, started_at = null
  where night_id = n.id and status in ('chamando', 'cantando');
  perform public.karaoke_renumerar(n.id);
end;
$$;

create or replace function public.karaoke_tv_evento(p_token_hash text, p_evento text, p_entry uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_noite uuid;
begin
  select t.night_id into v_noite from public.karaoke_tvs t
  join public.karaoke_nights n on n.id = t.night_id and n.status = 'aberta'
  where t.token_hash = p_token_hash and t.revoked_at is null;
  if v_noite is not null then
    perform 1 from public.karaoke_nights where id = v_noite for update;
    if p_evento = 'comecar' then
      update public.karaoke_entries set starts_at = coalesce(starts_at, now() + interval '5 seconds')
      where id = p_entry and night_id = v_noite and status = 'chamando';
    elsif p_evento = 'terminou' then
      update public.karaoke_entries set status = 'veredito', ended_at = now(), verdict_until = now() + interval '16 seconds'
      where id = p_entry and night_id = v_noite and status = 'cantando';
    elsif p_evento = 'seguir' then
      -- OK no controle depois da nota: não espera o resto do tempo.
      update public.karaoke_entries set verdict_until = now()
      where id = p_entry and night_id = v_noite and status = 'veredito'
        and verdict_until <= now() + interval '10 seconds';
    elsif p_evento = 'problema' then
      update public.karaoke_entries
      set status = 'fila', video_error = true, position = 0, call_until = null, starts_at = null, started_at = null
      where id = p_entry and night_id = v_noite and status = 'cantando';
      perform public.karaoke_renumerar(v_noite);
    end if;
    update public.karaoke_nights set last_activity_at = now() where id = v_noite;
  end if;
  return public.karaoke_tv_estado(p_token_hash);
end;
$$;

-- ---------------------------------------------------------------------------
-- Celular (membros aprovados)
-- ---------------------------------------------------------------------------

-- Um voto por pessoa em cada música, até o fim do rufar dos tambores. Dá para mudar de ideia.
create function public.karaoke_votar(p_entry uuid, p_gostei boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  n public.karaoke_nights := public.karaoke_exigir_noite();
  v_eu uuid := public.current_person_id();
  e public.karaoke_entries;
begin
  select * into e from public.karaoke_entries
  where id = p_entry and night_id = n.id
    and (status = 'cantando' or (status = 'veredito' and verdict_until > now() + interval '10 seconds'));
  if not found then
    raise exception 'A votação desta música já fechou.' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(e.singers) s where (s.value ->> 'pessoa_id')::uuid = v_eu) then
    perform public.raise_forbidden('Quem está no palco não vota em si mesmo.');
  end if;
  insert into public.karaoke_votes (entry_id, person_id, liked) values (e.id, v_eu, p_gostei)
  on conflict (entry_id, person_id) do update set liked = excluded.liked;
  update public.karaoke_nights set last_activity_at = now() where id = n.id;
end;
$$;

-- Sinal do ouvido do robô: "estou ouvindo" e, durante a música, a nota até aqui. Um ouvido por vez:
-- devolve false se outro celular já está ouvindo.
create function public.karaoke_ouvir(p_entry uuid default null, p_nota integer default null)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  n public.karaoke_nights := public.karaoke_exigir_noite();
  v_eu uuid := public.current_person_id();
begin
  if n.ear_person_id is distinct from v_eu and n.ear_seen_at > now() - interval '25 seconds' then
    return false;
  end if;
  update public.karaoke_nights set ear_person_id = v_eu, ear_seen_at = now() where id = n.id;
  if p_entry is not null and p_nota is not null then
    update public.karaoke_entries set robot_score = least(100, greatest(0, p_nota))
    where id = p_entry and night_id = n.id and status = 'cantando';
  end if;
  return true;
end;
$$;

create function public.karaoke_parar_de_ouvir()
returns void language plpgsql security definer set search_path = ''
as $$
declare
  n public.karaoke_nights := public.karaoke_exigir_noite();
begin
  update public.karaoke_nights set ear_person_id = null, ear_seen_at = null
  where id = n.id and ear_person_id = public.current_person_id();
end;
$$;

-- Modo tímido: quem canta, quem pediu, o anfitrião e o Mestre ligam e desligam.
create function public.karaoke_timido(p_entry uuid, p_ligado boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  n public.karaoke_nights := public.karaoke_exigir_noite();
  e public.karaoke_entries;
begin
  select * into e from public.karaoke_entries
  where id = p_entry and night_id = n.id and status in ('fila', 'chamando', 'cantando');
  if e.id is null or not exists (
    select 1 from jsonb_array_elements(e.singers) s
    where (s.value ->> 'pessoa_id')::uuid = public.current_person_id()
  ) then
    e := public.karaoke_exigir_pedido(n, p_entry);
  end if;
  update public.karaoke_entries set shy = coalesce(p_ligado, false) where id = e.id;
end;
$$;

create function public.karaoke_configurar_zoeiras(p_ligado boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  n public.karaoke_nights := public.karaoke_exigir_noite();
begin
  if not public.karaoke_manda(n) then
    perform public.raise_forbidden('Só o anfitrião da noite ou o Mestre ligam e desligam as zoeiras.');
  end if;
  update public.karaoke_nights set jokes = coalesce(p_ligado, true) where id = n.id;
end;
$$;

-- As funções refeitas acima mantêm as permissões da migração 39; aqui entram só as novas.
revoke execute on function public.karaoke_nota_json(public.karaoke_entries) from public, anon, authenticated, service_role;
revoke execute on function
  public.karaoke_votar(uuid, boolean), public.karaoke_ouvir(uuid, integer), public.karaoke_parar_de_ouvir(),
  public.karaoke_timido(uuid, boolean), public.karaoke_configurar_zoeiras(boolean)
from public, anon, authenticated, service_role;
grant execute on function
  public.karaoke_votar(uuid, boolean), public.karaoke_ouvir(uuid, integer), public.karaoke_parar_de_ouvir(),
  public.karaoke_timido(uuid, boolean), public.karaoke_configurar_zoeiras(boolean)
to authenticated;
