-- Karaokê da Taverna, etapas 1 e 2 (decisão 146): noite, passe da TV (sem login) e fila.
--
-- As tabelas ficam fechadas: ninguém lê nem escreve direto. Membros usam as funções abaixo
-- (security definer) e a TV fala só com o servidor do site, que usa as funções "karaoke_tv_*"
-- com a chave secreta. A TV nunca tem conta: só um passe aleatório daquela noite.

create table public.karaoke_nights (
  id uuid primary key default gen_random_uuid(),
  host_person_id uuid references public.people (id) on delete set null,
  status text not null default 'aberta' check (status in ('aberta', 'encerrada')),
  -- Nome secreto do canal de tempo real (só quem está na noite conhece).
  channel uuid not null default gen_random_uuid(),
  rotation boolean not null default false,
  paused boolean not null default false,
  created_at timestamptz not null default now(),
  last_activity_at timestamptz not null default now(),
  closed_at timestamptz
);
-- Uma noite aberta por vez.
create unique index karaoke_nights_uma_aberta on public.karaoke_nights ((true)) where status = 'aberta';

create table public.karaoke_tvs (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  -- SHA-256 do passe guardado no cookie da TV: o passe em si nunca fica no banco.
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  night_id uuid references public.karaoke_nights (id) on delete cascade,
  approved_by uuid references public.people (id) on delete set null,
  created_at timestamptz not null default now(),
  code_expires_at timestamptz not null default now() + interval '10 minutes',
  last_seen_at timestamptz,
  revoked_at timestamptz
);
create index karaoke_tvs_night_idx on public.karaoke_tvs (night_id);

create table public.karaoke_entries (
  id uuid primary key default gen_random_uuid(),
  night_id uuid not null references public.karaoke_nights (id) on delete cascade,
  requested_by uuid references public.people (id) on delete set null,
  video_id text not null check (video_id ~ '^[A-Za-z0-9_-]{11}$'),
  title text not null check (length(title) between 1 and 200),
  video_channel text check (length(video_channel) <= 120),
  duration_seconds integer check (duration_seconds between 1 and 36000),
  -- 1 ou 2 cantores: [{"pessoa_id": uuid | null, "nome": texto}].
  singers jsonb not null check (jsonb_typeof(singers) = 'array' and jsonb_array_length(singers) between 1 and 2),
  position numeric not null,
  status text not null default 'fila'
    check (status in ('fila', 'chamando', 'cantando', 'cantada', 'pulada', 'cancelada')),
  misses integer not null default 0,
  -- O vídeo não tocou na TV: fica no lugar, mas só é chamado depois de trocar a música.
  video_error boolean not null default false,
  call_until timestamptz,
  starts_at timestamptz,
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now()
);
create index karaoke_entries_fila_idx on public.karaoke_entries (night_id, status, position);
create unique index karaoke_entries_um_no_palco on public.karaoke_entries (night_id)
  where status in ('chamando', 'cantando');

-- Buscas do YouTube já feitas: poupa as 100 buscas grátis por dia. No máximo 30 dias (regra do YouTube).
create table public.karaoke_searches (
  query text primary key check (length(query) between 1 and 120),
  results jsonb not null,
  fetched_at timestamptz not null default now()
);

alter table public.karaoke_nights enable row level security;
alter table public.karaoke_tvs enable row level security;
alter table public.karaoke_entries enable row level security;
alter table public.karaoke_searches enable row level security;
revoke all on public.karaoke_nights, public.karaoke_tvs, public.karaoke_entries, public.karaoke_searches
  from anon, authenticated;
grant select, insert, update, delete on public.karaoke_searches to service_role;

-- ---------------------------------------------------------------------------
-- Uso interno
-- ---------------------------------------------------------------------------

-- Encerra a noite: a fila que sobrou é cancelada e a TV perde o passe.
create function public.karaoke_fechar_noite(p_night uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  update public.karaoke_nights set status = 'encerrada', closed_at = now() where id = p_night and status = 'aberta';
  update public.karaoke_entries
  set status = case when status = 'cantando' then 'cantada' else 'cancelada' end, ended_at = now()
  where night_id = p_night and status in ('fila', 'chamando', 'cantando');
  update public.karaoke_tvs set revoked_at = now() where night_id = p_night and revoked_at is null;
end;
$$;

-- Noite aberta agora. Fecha antes a que passou de 3 horas parada ou de 12 horas no total.
create function public.karaoke_noite_aberta()
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v record;
begin
  select id, created_at, last_activity_at into v from public.karaoke_nights where status = 'aberta';
  if not found then return null; end if;
  if v.last_activity_at < now() - interval '3 hours' or v.created_at < now() - interval '12 hours' then
    perform public.karaoke_fechar_noite(v.id);
    return null;
  end if;
  return v.id;
end;
$$;

-- Membro aprovado na noite aberta (trava a noite para as mudanças da fila não se atropelarem).
create function public.karaoke_exigir_noite()
returns public.karaoke_nights language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  v public.karaoke_nights;
begin
  if not public.is_approved() then
    perform public.raise_forbidden('Só membros aprovados usam o karaokê.');
  end if;
  v_id := public.karaoke_noite_aberta();
  if v_id is not null then
    select * into v from public.karaoke_nights where id = v_id and status = 'aberta' for update;
  end if;
  if v.id is null then
    raise exception 'O palco está fechado. Abra o site na TV e libere pelo celular.' using errcode = '22023';
  end if;
  return v;
end;
$$;

create function public.karaoke_manda(p_night public.karaoke_nights)
returns boolean language sql stable security definer set search_path = ''
as $$
  select public.is_admin() or coalesce(p_night.host_person_id = public.current_person_id(), false);
$$;

-- Pedido da noite que a pessoa pode mudar: o próprio, ou qualquer um para o anfitrião e o Mestre.
create function public.karaoke_exigir_pedido(p_night public.karaoke_nights, p_entry uuid)
returns public.karaoke_entries language plpgsql security definer set search_path = ''
as $$
declare
  v public.karaoke_entries;
begin
  select * into v from public.karaoke_entries
  where id = p_entry and night_id = p_night.id and status in ('fila', 'chamando', 'cantando');
  if not found then
    raise exception 'Essa música não está mais na fila.' using errcode = '22023';
  end if;
  if not public.karaoke_manda(p_night) and v.requested_by is distinct from public.current_person_id() then
    perform public.raise_forbidden('Só quem pediu, o anfitrião da noite ou o Mestre mudam esta música.');
  end if;
  return v;
end;
$$;

-- Confere e padroniza os cantores. Pessoa do grupo usa o nome do cadastro; convidado, o nome digitado.
create function public.karaoke_cantores(p_singers jsonb)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  v_item jsonb;
  v_id uuid;
  v_nome text;
  v_lista jsonb := '[]'::jsonb;
begin
  if p_singers is null or jsonb_typeof(p_singers) <> 'array' or jsonb_array_length(p_singers) not between 1 and 2 then
    raise exception 'Escolha um cantor, ou dois para um dueto.' using errcode = '22023';
  end if;
  for v_item in select value from jsonb_array_elements(p_singers) loop
    v_id := nullif(v_item ->> 'pessoa_id', '')::uuid;
    if v_id is not null then
      select name into v_nome from public.people where id = v_id and status = 'approved';
      if not found then
        raise exception 'Cantor não encontrado.' using errcode = '22023';
      end if;
    else
      v_nome := regexp_replace(trim(coalesce(v_item ->> 'nome', '')), '\s+', ' ', 'g');
      if length(v_nome) not between 1 and 40 then
        raise exception 'O nome do cantor precisa ter de 1 a 40 letras.' using errcode = '22023';
      end if;
    end if;
    v_lista := v_lista || jsonb_build_object('pessoa_id', v_id, 'nome', v_nome);
  end loop;
  if jsonb_array_length(v_lista) = 2 and v_lista -> 0 = v_lista -> 1 then
    raise exception 'Escolha duas pessoas diferentes para o dueto.' using errcode = '22023';
  end if;
  return v_lista;
end;
$$;

-- Anda com o palco conforme o relógio: começa a música confirmada, registra falta e chama o próximo.
create function public.karaoke_andar(p_night uuid)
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

  select * into a from public.karaoke_entries where night_id = p_night and status in ('chamando', 'cantando');
  if found then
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

create function public.karaoke_renumerar(p_night uuid)
returns void language sql security definer set search_path = ''
as $$
  update public.karaoke_entries e set position = o.n
  from (
    select id, row_number() over (order by position, created_at) as n
    from public.karaoke_entries where night_id = p_night and status = 'fila'
  ) o
  where e.id = o.id and e.position <> o.n;
$$;

create function public.karaoke_pedido_json(e public.karaoke_entries)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', e.id, 'video_id', e.video_id, 'titulo', e.title, 'canal_video', e.video_channel,
    'duracao', e.duration_seconds, 'status', e.status, 'pedido_por', e.requested_by,
    'faltas', e.misses, 'problema', e.video_error,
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

-- Retrato da noite, igual para a TV e para os celulares.
create function public.karaoke_noite_json(p_night uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', n.id, 'canal', n.channel, 'anfitriao_id', n.host_person_id,
    'anfitriao', (select name from public.people where id = n.host_person_id),
    'rodizio', n.rotation, 'pausada', n.paused, 'aberta', n.status = 'aberta',
    'tv_ligada', exists (
      select 1 from public.karaoke_tvs t
      where t.night_id = n.id and t.revoked_at is null and t.last_seen_at > now() - interval '30 seconds'
    ),
    'atual', (
      select public.karaoke_pedido_json(e) from public.karaoke_entries e
      where e.night_id = n.id and e.status in ('chamando', 'cantando')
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

-- ---------------------------------------------------------------------------
-- Celular (membros aprovados)
-- ---------------------------------------------------------------------------

create function public.karaoke_estado()
returns jsonb language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_approved() then
    perform public.raise_forbidden('Só membros aprovados usam o karaokê.');
  end if;
  return public.karaoke_noite_json(public.karaoke_noite_aberta());
end;
$$;

-- Libera a TV que mostra este código. Sem noite aberta, abre uma e quem liberou vira anfitrião.
create function public.karaoke_liberar_tv(p_code text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_eu uuid := public.current_person_id();
  v_tv uuid;
  v_noite public.karaoke_nights;
  v_id uuid;
begin
  if not public.is_approved() then
    perform public.raise_forbidden('Só membros aprovados liberam a TV.');
  end if;
  select id into v_tv from public.karaoke_tvs
  where code = upper(trim(coalesce(p_code, ''))) and night_id is null and revoked_at is null and code_expires_at > now()
  for update;
  if not found then
    raise exception 'Esse código venceu ou não existe. Confira o que está na TV agora.' using errcode = '22023';
  end if;

  v_id := public.karaoke_noite_aberta();
  if v_id is null then
    -- Títulos vindos do YouTube não ficam guardados por mais de 30 dias.
    delete from public.karaoke_searches where fetched_at < now() - interval '30 days';
    update public.karaoke_entries set title = 'Música de outra noite', video_channel = null, duration_seconds = null
    where created_at < now() - interval '30 days' and title <> 'Música de outra noite';
    insert into public.karaoke_nights (host_person_id) values (v_eu) returning id into v_id;
  else
    select * into v_noite from public.karaoke_nights where id = v_id for update;
    if not public.karaoke_manda(v_noite) and exists (
      select 1 from public.karaoke_tvs
      where night_id = v_id and revoked_at is null and last_seen_at > now() - interval '30 seconds'
    ) then
      perform public.raise_forbidden('Já há uma TV ligada. Só o anfitrião da noite ou o Mestre trocam de TV.');
    end if;
    -- Uma TV por noite: a nova toma o lugar da anterior.
    update public.karaoke_tvs set revoked_at = now() where night_id = v_id and revoked_at is null;
    update public.karaoke_nights set last_activity_at = now() where id = v_id;
  end if;
  update public.karaoke_tvs set night_id = v_id, approved_by = v_eu, last_seen_at = now() where id = v_tv;
end;
$$;

create function public.karaoke_pedir(
  p_video_id text, p_title text, p_video_channel text, p_duration integer, p_singers jsonb
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  n public.karaoke_nights := public.karaoke_exigir_noite();
  v_eu uuid := public.current_person_id();
  v_id uuid;
begin
  if (select count(*) from public.karaoke_entries where night_id = n.id and status = 'fila') >= 60 then
    raise exception 'A fila está cheia. Espere algumas músicas.' using errcode = '22023';
  end if;
  if not public.karaoke_manda(n) and (
    select count(*) from public.karaoke_entries where night_id = n.id and status = 'fila' and requested_by = v_eu
  ) >= 5 then
    raise exception 'Você já tem 5 músicas na fila. Cante uma antes de pedir outra.' using errcode = '22023';
  end if;
  insert into public.karaoke_entries
    (night_id, requested_by, video_id, title, video_channel, duration_seconds, singers, position)
  values (
    n.id, v_eu, p_video_id, left(trim(p_title), 200), left(nullif(trim(p_video_channel), ''), 120), p_duration,
    public.karaoke_cantores(p_singers),
    coalesce((select max(position) from public.karaoke_entries where night_id = n.id and status = 'fila'), 0) + 1
  )
  returning id into v_id;
  update public.karaoke_nights set last_activity_at = now() where id = n.id;
  return v_id;
end;
$$;

-- Troca a música mantendo o lugar na fila.
create function public.karaoke_trocar_musica(
  p_entry uuid, p_video_id text, p_title text, p_video_channel text, p_duration integer
)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  n public.karaoke_nights := public.karaoke_exigir_noite();
  e public.karaoke_entries := public.karaoke_exigir_pedido(n, p_entry);
begin
  if e.status = 'cantando' then
    raise exception 'Essa música já está tocando.' using errcode = '22023';
  end if;
  update public.karaoke_entries
  set video_id = p_video_id, title = left(trim(p_title), 200),
      video_channel = left(nullif(trim(p_video_channel), ''), 120), duration_seconds = p_duration, video_error = false
  where id = e.id;
  update public.karaoke_nights set last_activity_at = now() where id = n.id;
end;
$$;

create function public.karaoke_trocar_cantores(p_entry uuid, p_singers jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  n public.karaoke_nights := public.karaoke_exigir_noite();
  e public.karaoke_entries := public.karaoke_exigir_pedido(n, p_entry);
begin
  update public.karaoke_entries set singers = public.karaoke_cantores(p_singers) where id = e.id;
end;
$$;

-- Muda a posição (1 = próxima). Quem pediu só pode descer a própria; o anfitrião e o Mestre, qualquer uma.
create function public.karaoke_mover(p_entry uuid, p_position integer)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  n public.karaoke_nights := public.karaoke_exigir_noite();
  e public.karaoke_entries := public.karaoke_exigir_pedido(n, p_entry);
begin
  if e.status <> 'fila' then
    raise exception 'Essa música já saiu da fila de espera.' using errcode = '22023';
  end if;
  perform public.karaoke_renumerar(n.id);
  select * into e from public.karaoke_entries where id = p_entry;
  if p_position = e.position then return; end if;
  if p_position < e.position and not public.karaoke_manda(n) then
    perform public.raise_forbidden('Você pode ceder a vez, mas só o anfitrião da noite sobe uma música.');
  end if;
  update public.karaoke_entries
  set position = greatest(1, p_position) + case when p_position > e.position then 0.5 else -0.5 end
  where id = e.id;
  perform public.karaoke_renumerar(n.id);
end;
$$;

-- Tira da fila ou, se já está no palco, pula.
create function public.karaoke_cancelar(p_entry uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  n public.karaoke_nights := public.karaoke_exigir_noite();
  e public.karaoke_entries := public.karaoke_exigir_pedido(n, p_entry);
begin
  update public.karaoke_entries
  set status = case when e.status = 'cantando' then 'pulada' else 'cancelada' end, ended_at = now()
  where id = e.id;
  update public.karaoke_nights set last_activity_at = now(), paused = false where id = n.id;
end;
$$;

-- Resposta à convocação: 'indo' (começa em 5 segundos), 'mais_tempo' (+30 s) ou 'passar' (desce uma posição).
create function public.karaoke_responder(p_entry uuid, p_resposta text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  n public.karaoke_nights := public.karaoke_exigir_noite();
  e public.karaoke_entries;
  v_primeira numeric;
begin
  select * into e from public.karaoke_entries where id = p_entry and night_id = n.id and status = 'chamando';
  if not found then
    raise exception 'Essa música não está sendo chamada agora.' using errcode = '22023';
  end if;
  -- Quem foi escolhido para cantar também responde, mesmo que outra pessoa tenha pedido.
  if not exists (
    select 1 from jsonb_array_elements(e.singers) s
    where (s.value ->> 'pessoa_id')::uuid = public.current_person_id()
  ) then
    e := public.karaoke_exigir_pedido(n, p_entry);
  end if;

  if p_resposta = 'indo' then
    update public.karaoke_entries set starts_at = coalesce(starts_at, now() + interval '5 seconds') where id = e.id;
  elsif p_resposta = 'mais_tempo' then
    update public.karaoke_entries
    set call_until = least(greatest(call_until, now()) + interval '30 seconds', now() + interval '3 minutes'),
        starts_at = null
    where id = e.id;
  elsif p_resposta = 'passar' then
    select min(position) into v_primeira from public.karaoke_entries where night_id = n.id and status = 'fila';
    if v_primeira is null then
      raise exception 'Não há ninguém depois para passar a vez.' using errcode = '22023';
    end if;
    update public.karaoke_entries
    set status = 'fila', call_until = null, starts_at = null, position = v_primeira + 0.5 where id = e.id;
    perform public.karaoke_renumerar(n.id);
    -- Chama o seguinte já, para o rodízio não escolher de novo quem acabou de passar a vez.
    update public.karaoke_entries set status = 'chamando', call_until = now() + interval '60 seconds'
    where id = (
      select id from public.karaoke_entries
      where night_id = n.id and status = 'fila' and not video_error and id <> e.id order by position limit 1
    );
  else
    raise exception 'Resposta inválida.' using errcode = '22023';
  end if;
  update public.karaoke_nights set last_activity_at = now() where id = n.id;
end;
$$;

create function public.karaoke_pausar(p_pausada boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  n public.karaoke_nights := public.karaoke_exigir_noite();
  v_atual uuid;
begin
  select id into v_atual from public.karaoke_entries where night_id = n.id and status = 'cantando';
  if v_atual is null then
    raise exception 'Nenhuma música tocando agora.' using errcode = '22023';
  end if;
  perform public.karaoke_exigir_pedido(n, v_atual);
  update public.karaoke_nights set paused = coalesce(p_pausada, false), last_activity_at = now() where id = n.id;
end;
$$;

create function public.karaoke_configurar_rodizio(p_ligado boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  n public.karaoke_nights := public.karaoke_exigir_noite();
begin
  if not public.karaoke_manda(n) then
    perform public.raise_forbidden('Só o anfitrião da noite ou o Mestre mudam o rodízio.');
  end if;
  update public.karaoke_nights set rotation = coalesce(p_ligado, false) where id = n.id;
end;
$$;

create function public.karaoke_desconectar_tv()
returns void language plpgsql security definer set search_path = ''
as $$
declare
  n public.karaoke_nights := public.karaoke_exigir_noite();
begin
  if not public.karaoke_manda(n) then
    perform public.raise_forbidden('Só o anfitrião da noite ou o Mestre desconectam a TV.');
  end if;
  update public.karaoke_tvs set revoked_at = now() where night_id = n.id and revoked_at is null;
  -- A música que estava no palco volta para o começo da fila, à espera de outra TV.
  update public.karaoke_entries
  set status = 'fila', position = 0, call_until = null, starts_at = null, started_at = null
  where night_id = n.id and status in ('chamando', 'cantando');
  perform public.karaoke_renumerar(n.id);
end;
$$;

create function public.karaoke_encerrar()
returns void language plpgsql security definer set search_path = ''
as $$
declare
  n public.karaoke_nights := public.karaoke_exigir_noite();
begin
  if not public.karaoke_manda(n) then
    perform public.raise_forbidden('Só o anfitrião da noite ou o Mestre fecham o palco.');
  end if;
  perform public.karaoke_fechar_noite(n.id);
end;
$$;

-- Músicas que o grupo cantou nos últimos 30 dias, das mais pedidas para as menos.
create function public.karaoke_mais_cantadas()
returns table (video_id text, titulo text, canal_video text, duracao integer, vezes bigint)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_approved() then return; end if;
  return query
    select e.video_id, (array_agg(e.title order by e.created_at desc))[1],
           (array_agg(e.video_channel order by e.created_at desc))[1], max(e.duration_seconds), count(*)
    from public.karaoke_entries e
    where e.status = 'cantada' and e.created_at > now() - interval '30 days'
    group by e.video_id order by count(*) desc, max(e.created_at) desc limit 12;
end;
$$;

-- ---------------------------------------------------------------------------
-- TV (só o servidor do site, com a chave secreta)
-- ---------------------------------------------------------------------------

create function public.karaoke_tv_criar(p_code text, p_token_hash text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  -- Códigos que ninguém usou somem; guarda no máximo os 50 mais novos à espera.
  delete from public.karaoke_tvs where night_id is null and code_expires_at < now();
  delete from public.karaoke_tvs where id in (
    select id from public.karaoke_tvs where night_id is null order by created_at desc offset 49
  );
  insert into public.karaoke_tvs (code, token_hash) values (p_code, p_token_hash);
end;
$$;

-- O que a TV deve mostrar agora. Também faz o palco andar.
create function public.karaoke_tv_estado(p_token_hash text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  t public.karaoke_tvs;
begin
  select * into t from public.karaoke_tvs where token_hash = p_token_hash;
  if not found then return jsonb_build_object('fase', 'sem_passe'); end if;
  if t.night_id is null then
    if t.code_expires_at < now() then return jsonb_build_object('fase', 'sem_passe'); end if;
    return jsonb_build_object('fase', 'aguardando', 'codigo', t.code,
      'restante', ceil(extract(epoch from t.code_expires_at - now())));
  end if;
  perform public.karaoke_noite_aberta();
  select * into t from public.karaoke_tvs where id = t.id;
  if t.revoked_at is not null then
    if exists (select 1 from public.karaoke_nights where id = t.night_id and status = 'encerrada'
               and closed_at > now() - interval '2 minutes') then
      return jsonb_build_object('fase', 'encerrada', 'noite', public.karaoke_noite_json(t.night_id));
    end if;
    return jsonb_build_object('fase', 'sem_passe');
  end if;
  update public.karaoke_tvs set last_seen_at = now() where id = t.id;
  perform public.karaoke_andar(t.night_id);
  return jsonb_build_object('fase', 'palco', 'noite', public.karaoke_noite_json(t.night_id));
end;
$$;

-- Avisos da TV: 'comecar' (OK no controle), 'terminou' (fim do vídeo) e 'problema' (vídeo não toca).
create function public.karaoke_tv_evento(p_token_hash text, p_evento text, p_entry uuid)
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
      update public.karaoke_entries set status = 'cantada', ended_at = now()
      where id = p_entry and night_id = v_noite and status = 'cantando';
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
-- Quem pode chamar o quê
-- ---------------------------------------------------------------------------
do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as assinatura, p.proname
    from pg_proc p join pg_namespace s on s.oid = p.pronamespace
    where s.nspname = 'public' and p.proname like 'karaoke\_%'
  loop
    execute format('revoke execute on function %s from public, anon, authenticated, service_role', f.assinatura);
    if f.proname like 'karaoke\_tv\_%' then
      execute format('grant execute on function %s to service_role', f.assinatura);
    elsif f.proname in (
      'karaoke_estado', 'karaoke_liberar_tv', 'karaoke_pedir', 'karaoke_trocar_musica', 'karaoke_trocar_cantores',
      'karaoke_mover', 'karaoke_cancelar', 'karaoke_responder', 'karaoke_pausar', 'karaoke_configurar_rodizio',
      'karaoke_desconectar_tv', 'karaoke_encerrar', 'karaoke_mais_cantadas'
    ) then
      execute format('grant execute on function %s to authenticated', f.assinatura);
    end if;
  end loop;
end $$;
