-- Conquistas (achievements) — pedido do dono em 09/12/2026, decisão 135.
-- O catálogo com textos, frases e ícones fica em src/lib/conquistas/catalogo.ts; aqui só os ids e
-- nomes (para o aviso no sino) e as regras de cada uma. Tudo é concedido pelo próprio banco, por
-- gatilhos nas tabelas de sempre, então vale para qualquer caminho (tela, webhook do Pix, importação).
-- Quem já usava o site ganha as conquistas antigas no fim desta migração, marcadas como retroativas
-- (o site mostra um aviso só: "Você já tinha N conquistas!").

create table public.achievements (
  id text primary key,
  name text not null,
  tier text not null check (tier in ('bronze', 'prata', 'ouro', 'lendaria'))
);
insert into public.achievements (id, name, tier) values
  ('bem_vindo', 'Bem-vindo à Taverna', 'bronze'),
  ('cara_nova', 'Cara nova', 'bronze'),
  ('ponto_partida', 'Ponto de partida', 'bronze'),
  ('cla_formado', 'Clã formado', 'prata'),
  ('nome_guerra', 'Nome de guerra', 'bronze'),
  ('primeiro_voto', 'Primeiro voto', 'bronze'),
  ('agenda_ferro', 'Agenda de ferro', 'prata'),
  ('critico', 'Crítico de estalagem', 'bronze'),
  ('olheiro', 'Olheiro', 'prata'),
  ('dedo_ouro', 'Dedo de ouro', 'ouro'),
  ('oraculo', 'Oráculo', 'ouro'),
  ('palavra_dada', 'Palavra dada', 'bronze'),
  ('desculpa', 'Mestre da desculpa', 'bronze'),
  ('vira_casaca', 'Vira-casaca', 'prata'),
  ('familia_completa', 'Família completa', 'prata'),
  ('primeira_moeda', 'Primeira moeda', 'bronze'),
  ('pix_encantado', 'Pix encantado', 'bronze'),
  ('ritual_mensal', 'Ritual mensal', 'prata'),
  ('guardiao', 'Guardião do Baú', 'ouro'),
  ('mecenas', 'Mecenas do Baú', 'lendaria'),
  ('despensa', 'Despensa abastecida', 'bronze'),
  ('lista_10', 'Lista de 10', 'prata'),
  ('comprador', 'Comprador oficial', 'prata'),
  ('taverneiro', 'Taverneiro honorário', 'bronze'),
  ('extras', 'Topa tudo', 'bronze'),
  ('abstemio', 'Abstêmio de carteirinha', 'bronze'),
  ('mapa_mina', 'Mapa da mina', 'prata'),
  ('longa_jornada', 'Longa jornada', 'prata'),
  ('primeiro_brinde', 'Primeiro brinde', 'bronze'),
  ('bardo', 'Bardo da taverna', 'prata'),
  ('lenda_falatorio', 'Lenda do falatório', 'ouro'),
  ('curioso', 'Curioso', 'bronze'),
  ('sabio', 'Sábio da taverna', 'ouro'),
  ('arauto', 'Arauto', 'bronze'),
  ('primeira_aventura', 'Primeira aventura', 'prata'),
  ('veterano', 'Veterano', 'ouro'),
  ('lenda_viva', 'Lenda viva', 'lendaria'),
  ('pilar', 'Pilar da Taverna', 'lendaria'),
  ('um_ano', 'Um ano de Taverna', 'lendaria'),
  ('fundador', 'Fundador', 'lendaria'),
  ('coruja', 'Coruja da madrugada', 'prata'),
  ('indeciso', 'Indeciso profissional', 'prata'),
  ('exigente', 'Vossa Exigência', 'ouro'),
  ('vizinho', 'Vizinho da estalagem', 'bronze'),
  ('fala_sozinho', 'Monólogo', 'prata'),
  ('arrependido', 'Arrependido', 'bronze'),
  ('duvida_eterna', 'Dúvida eterna', 'bronze'),
  ('sem_freio', 'Sem freio no carrinho', 'prata'),
  ('muda_cara', 'Crise de identidade', 'bronze'),
  ('zerou', 'Zerou a Taverna', 'lendaria');

alter table public.achievements enable row level security;
grant select on public.achievements to authenticated;
create policy achievements_select on public.achievements for select to authenticated using (true);

create table public.person_achievements (
  person_id uuid not null references public.people (id) on delete cascade,
  achievement_id text not null references public.achievements (id) on delete cascade,
  unlocked_at timestamptz not null default now(),
  -- Ganha na migração (quem já tinha feito antes de as conquistas existirem).
  retroativa boolean not null default false,
  -- Quando o aviso apareceu na tela da pessoa (null = ainda não viu).
  seen_at timestamptz,
  primary key (person_id, achievement_id)
);
create index person_achievements_nao_vistas on public.person_achievements (person_id) where seen_at is null;

alter table public.person_achievements enable row level security;
grant select, update (seen_at) on public.person_achievements to authenticated;
-- Os membros veem as conquistas de todos (para o perfil e a família); só a pessoa marca o aviso como visto.
create policy person_achievements_select on public.person_achievements for select to authenticated
  using ((select public.is_approved()));
create policy person_achievements_update on public.person_achievements for update to authenticated
  using (person_id = (select public.current_person_id()))
  with check (person_id = (select public.current_person_id()));

alter publication supabase_realtime add table public.person_achievements;

-- Contadores das conquistas que dependem de mudança (trocar de ideia, trocar voto, trocar avatar,
-- marcar itens como comprados). Só o banco mexe.
create table public.achievement_counters (
  person_id uuid not null references public.people (id) on delete cascade,
  key text not null,
  value integer not null default 0,
  primary key (person_id, key)
);
alter table public.achievement_counters enable row level security;

create or replace function public.somar_contador_conquista(p_person uuid, p_key text)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.achievement_counters (person_id, key, value) values (p_person, p_key, 1)
  on conflict (person_id, key) do update set value = public.achievement_counters.value + 1;
$$;

create or replace function public.contador_conquista(p_person uuid, p_key text)
returns integer
language sql stable security definer set search_path = ''
as $$
  select coalesce((select value from public.achievement_counters where person_id = p_person and key = p_key), 0);
$$;

-- ---------------------------------------------------------------------------
-- Regras: confere tudo de uma pessoa e concede o que faltar (nunca duplica, nunca tira).
-- ---------------------------------------------------------------------------
create or replace function public.avaliar_conquistas(p_person uuid, p_retroativa boolean default false)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v public.people%rowtype;
  h uuid;
  g text[] := '{}';
  n_msgs integer;
  n_itens integer;
  n_meses integer;
  n_aventuras integer;
  n_novas integer := 0;
  v_total integer;
  v_minhas integer;
begin
  select * into v from public.people where id = p_person;
  if not found or v.user_id is null or v.status <> 'approved' then
    return 0;
  end if;
  h := v.household_id;

  -- Primeiros passos
  g := g || 'bem_vindo'::text;
  if v.avatar is not null or v.avatar_path is not null then g := g || 'cara_nova'::text; end if;
  if v.epithet is not null then g := g || 'nome_guerra'::text; end if;
  if (select count(*) from public.people where household_id = h and user_id is not null) >= 2 then
    g := g || 'cla_formado'::text;
  end if;

  -- Conselho
  if exists (select 1 from public.date_reactions where person_id = v.id) then g := g || 'primeiro_voto'::text; end if;
  if exists (
       select 1 from public.events e
       where e.phase <> 'cancelada' and (e.chosen_date_option_id is not null or e.start_date is not null)
     )
     or exists (
       select 1 from public.events e
       where exists (select 1 from public.date_options o where o.event_id = e.id)
         and not exists (
           select 1 from public.date_options o
           where o.event_id = e.id
             and not exists (select 1 from public.date_reactions r where r.date_option_id = o.id and r.person_id = v.id)
         )
     ) then
    g := g || 'agenda_ferro'::text;
  end if;
  if exists (select 1 from public.accommodation_reactions where person_id = v.id) then g := g || 'critico'::text; end if;
  if exists (select 1 from public.accommodations where created_by = v.id) then g := g || 'olheiro'::text; end if;
  if exists (
    select 1 from public.events e join public.accommodations a on a.id = e.chosen_accommodation_id
    where a.created_by = v.id
  ) then
    g := g || 'dedo_ouro'::text;
  end if;
  if (
    select count(*) from public.events e
    where e.chosen_date_option_id is not null and e.chosen_accommodation_id is not null
      and exists (select 1 from public.date_reactions r
                  where r.date_option_id = e.chosen_date_option_id and r.person_id = v.id and r.value = 1)
      and exists (select 1 from public.accommodation_reactions r
                  where r.accommodation_id = e.chosen_accommodation_id and r.person_id = v.id and r.value = 1)
  ) >= 3 then
    g := g || 'oraculo'::text;
  end if;

  -- Presença
  if exists (select 1 from public.attendances where person_id = v.id and status = 'vai') then
    g := g || 'palavra_dada'::text;
  end if;
  if exists (select 1 from public.attendances where person_id = v.id and status = 'nao_vai') then
    g := g || 'desculpa'::text;
  end if;
  if public.contador_conquista(v.id, 'vira_casaca') >= 1 then g := g || 'vira_casaca'::text; end if;
  if (select count(*) from public.people where household_id = h) >= 2
     and exists (
       select 1 from public.events e
       where e.phase <> 'cancelada'
         and not exists (
           select 1 from public.people p
           where p.household_id = h
             and not exists (select 1 from public.attendances a
                             where a.event_id = e.id and a.person_id = p.id and a.status = 'vai')
         )
     ) then
    g := g || 'familia_completa'::text;
  end if;

  -- Baú (opcional: comemora, nunca cobra)
  select count(distinct date_trunc('month', occurred_on)) into n_meses
  from public.fund_transactions
  where household_id = h and kind = 'entrada' and status = 'confirmado';
  if n_meses >= 1 then g := g || 'primeira_moeda'::text; end if;
  if n_meses >= 3 then g := g || 'guardiao'::text; end if;
  if n_meses >= 12 then g := g || 'mecenas'::text; end if;
  if exists (select 1 from public.pix_checkouts where household_id = h and status = 'pago') then
    g := g || 'pix_encantado'::text;
  end if;
  if exists (select 1 from public.deposit_plans where household_id = h) then g := g || 'ritual_mensal'::text; end if;

  -- Armazém e custos
  select count(*) into n_itens from public.pantry_items where created_by = v.id;
  if n_itens >= 1 then g := g || 'despensa'::text; end if;
  if n_itens >= 10 then g := g || 'lista_10'::text; end if;
  if public.contador_conquista(v.id, 'comprados') >= 5 then g := g || 'comprador'::text; end if;
  if exists (select 1 from public.attendances where person_id = v.id and alcohol_opt_in) then
    g := g || 'taverneiro'::text;
  end if;
  if exists (select 1 from public.attendances where person_id = v.id and status = 'vai' and not alcohol_opt_in) then
    g := g || 'abstemio'::text;
  end if;
  if exists (select 1 from public.cost_item_optins where person_id = v.id) then g := g || 'extras'::text; end if;

  -- Estrada
  if exists (select 1 from public.households where id = h and origin_lat is not null) then
    g := g || 'ponto_partida'::text;
  end if;
  if exists (select 1 from public.meeting_points where created_by = v.id) then g := g || 'mapa_mina'::text; end if;
  if exists (
    select 1 from public.events e
    join public.travel_times t on t.accommodation_id = e.chosen_accommodation_id and t.household_id = h
    where t.distance_meters > 300000
  ) then
    g := g || 'longa_jornada'::text;
  end if;
  if exists (
    select 1 from public.events e
    join public.travel_times t on t.accommodation_id = e.chosen_accommodation_id and t.household_id = h
    where t.distance_meters < 30000
  ) then
    g := g || 'vizinho'::text;
  end if;

  -- Taverna (chat)
  select count(*) into n_msgs from public.chat_messages where author_person_id = v.id;
  if n_msgs >= 1 then g := g || 'primeiro_brinde'::text; end if;
  if n_msgs >= 100 then g := g || 'bardo'::text; end if;
  if n_msgs >= 1000 then g := g || 'lenda_falatorio'::text; end if;
  if exists (select 1 from public.chat_messages where author_person_id = v.id and is_question) then
    g := g || 'curioso'::text;
  end if;
  if (select count(*) from public.chat_messages where resolved_by = v.id and author_person_id <> v.id) >= 5 then
    g := g || 'sabio'::text;
  end if;
  if exists (
    select 1 from public.chat_mentions m join public.chat_messages c on c.id = m.message_id
    where c.author_person_id = v.id
  ) then
    g := g || 'arauto'::text;
  end if;

  -- Veteranos
  select count(*) into n_aventuras from public.events e
  where e.phase = 'concluida'
    and exists (select 1 from public.attendances a where a.event_id = e.id and a.person_id = v.id and a.status = 'vai');
  if n_aventuras >= 1 then g := g || 'primeira_aventura'::text; end if;
  if n_aventuras >= 3 then g := g || 'veterano'::text; end if;
  if n_aventuras >= 5 then g := g || 'lenda_viva'::text; end if;
  if exists (
    select 1 from public.events e
    where exists (select 1 from public.date_reactions r join public.date_options o on o.id = r.date_option_id
                  where o.event_id = e.id and r.person_id = v.id)
      and exists (select 1 from public.accommodation_reactions r join public.accommodations a on a.id = r.accommodation_id
                  where a.event_id = e.id and r.person_id = v.id)
      and exists (select 1 from public.attendances a where a.event_id = e.id and a.person_id = v.id and a.status = 'vai')
      and exists (select 1 from public.pantry_items i where i.event_id = e.id and i.created_by = v.id)
  ) and n_msgs >= 1 then
    g := g || 'pilar'::text;
  end if;
  if coalesce(v.approved_at, v.created_at) <= now() - interval '365 days' then g := g || 'um_ano'::text; end if;
  if exists (
    select 1 from public.attendances a
    where a.person_id = v.id and a.status = 'vai'
      and a.event_id = (select e.id from public.events e where e.phase = 'concluida'
                        order by coalesce(e.start_date, e.created_at::date), e.created_at limit 1)
  ) then
    g := g || 'fundador'::text;
  end if;

  -- Secretas
  if exists (
    select 1 from public.chat_messages
    where author_person_id = v.id and extract(hour from created_at at time zone 'America/Sao_Paulo') between 2 and 4
  ) then
    g := g || 'coruja'::text;
  end if;
  if exists (select 1 from public.achievement_counters where person_id = v.id and key like 'troca_voto:%' and value >= 3) then
    g := g || 'indeciso'::text;
  end if;
  if (select count(*) from public.accommodation_reactions where person_id = v.id and value = -1) >= 10 then
    g := g || 'exigente'::text;
  end if;
  if (
    select count(*) from (
      select author_person_id from public.chat_messages where deleted_at is null order by created_at desc limit 5
    ) t where t.author_person_id = v.id
  ) = 5 then
    g := g || 'fala_sozinho'::text;
  end if;
  if exists (select 1 from public.chat_messages where author_person_id = v.id and deleted_at is not null) then
    g := g || 'arrependido'::text;
  end if;
  if exists (
    select 1 from public.chat_messages
    where author_person_id = v.id and is_question and resolved_at is null and deleted_at is null
      and created_at < now() - interval '7 days'
  ) then
    g := g || 'duvida_eterna'::text;
  end if;
  if exists (
    select 1 from public.pantry_items i
    where i.created_by = v.id
      and (select count(*) from public.pantry_items j
           where j.created_by = v.id and j.created_at >= i.created_at and j.created_at < i.created_at + interval '2 minutes') >= 5
  ) then
    g := g || 'sem_freio'::text;
  end if;
  if public.contador_conquista(v.id, 'avatar') >= 5 then g := g || 'muda_cara'::text; end if;

  -- Concede as que faltam.
  with novas as (
    insert into public.person_achievements (person_id, achievement_id, retroativa)
    select v.id, x, p_retroativa from unnest(g) as x
    on conflict do nothing
    returning achievement_id
  )
  select count(*) into n_novas from novas;

  -- Zerou a Taverna: todas as outras.
  select count(*) into v_total from public.achievements where id <> 'zerou';
  select count(*) into v_minhas from public.person_achievements where person_id = v.id and achievement_id <> 'zerou';
  if v_minhas >= v_total then
    insert into public.person_achievements (person_id, achievement_id, retroativa)
    values (v.id, 'zerou', p_retroativa)
    on conflict do nothing;
    if found then n_novas := n_novas + 1; end if;
  end if;
  return n_novas;
end;
$$;

-- Aviso no sino para cada conquista nova (as retroativas não enchem o sino).
create or replace function public.person_achievements_avisar()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not new.retroativa then
    insert into public.notifications (recipient_person_id, kind, message, link)
    select new.person_id, 'conquista', format('Conquista desbloqueada: %s!', a.name), '/conquistas'
    from public.achievements a where a.id = new.achievement_id;
  end if;
  return null;
end;
$$;
create trigger person_achievements_avisar after insert on public.person_achievements
  for each row execute function public.person_achievements_avisar();

create or replace function public.avaliar_conquistas_de(p_ids uuid[], p_retroativa boolean default false)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  for v_id in select distinct x from unnest(p_ids) as x where x is not null loop
    perform public.avaliar_conquistas(v_id, p_retroativa);
  end loop;
end;
$$;

-- Para o site: confere as conquistas que dependem só do tempo (um ano, dúvida sem resposta).
create or replace function public.avaliar_minhas_conquistas()
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid := public.current_person_id();
begin
  if v_id is null or not public.is_approved() then
    return 0;
  end if;
  return public.avaliar_conquistas(v_id);
end;
$$;

-- Progresso das conquistas com meta (barra "37 de 100" no Salão de Troféus), da pessoa logada.
create or replace function public.progresso_minhas_conquistas()
returns table (chave text, valor integer)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v public.people%rowtype;
begin
  select * into v from public.people where user_id = auth.uid() and status = 'approved';
  if not found then
    return;
  end if;
  return query
  select 'mensagens', (select count(*)::int from public.chat_messages where author_person_id = v.id)
  union all
  select 'itens', (select count(*)::int from public.pantry_items where created_by = v.id)
  union all
  select 'comprados', public.contador_conquista(v.id, 'comprados')
  union all
  select 'meses', (select count(distinct date_trunc('month', occurred_on))::int from public.fund_transactions
                   where household_id = v.household_id and kind = 'entrada' and status = 'confirmado')
  union all
  select 'resolvidas', (select count(*)::int from public.chat_messages where resolved_by = v.id and author_person_id <> v.id)
  union all
  select 'aventuras', (select count(*)::int from public.events e where e.phase = 'concluida'
                       and exists (select 1 from public.attendances a
                                   where a.event_id = e.id and a.person_id = v.id and a.status = 'vai'))
  union all
  select 'oraculo', (select count(*)::int from public.events e
                     where e.chosen_date_option_id is not null and e.chosen_accommodation_id is not null
                       and exists (select 1 from public.date_reactions r where r.date_option_id = e.chosen_date_option_id
                                   and r.person_id = v.id and r.value = 1)
                       and exists (select 1 from public.accommodation_reactions r
                                   where r.accommodation_id = e.chosen_accommodation_id and r.person_id = v.id and r.value = 1));
end;
$$;

revoke execute on function
  public.avaliar_conquistas(uuid, boolean),
  public.avaliar_conquistas_de(uuid[], boolean),
  public.somar_contador_conquista(uuid, text),
  public.contador_conquista(uuid, text),
  public.avaliar_minhas_conquistas(),
  public.progresso_minhas_conquistas()
from public, anon, authenticated;
grant execute on function public.avaliar_minhas_conquistas(), public.progresso_minhas_conquistas() to authenticated;

-- ---------------------------------------------------------------------------
-- Contadores (mudanças)
-- ---------------------------------------------------------------------------
create or replace function public.conquistas_contar_mudancas()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_table_name = 'attendances' then
    if old.status in ('vai', 'nao_vai') and new.status in ('vai', 'nao_vai') and old.status <> new.status then
      perform public.somar_contador_conquista(new.person_id, 'vira_casaca');
    end if;
  elsif tg_table_name = 'date_reactions' then
    if tg_op = 'DELETE' then
      perform public.somar_contador_conquista(old.person_id, 'troca_voto:' || old.date_option_id);
    elsif old.value <> new.value then
      perform public.somar_contador_conquista(new.person_id, 'troca_voto:' || new.date_option_id);
    end if;
  elsif tg_table_name = 'pantry_items' then
    if new.purchased and not old.purchased and new.updated_by is not null then
      perform public.somar_contador_conquista(new.updated_by, 'comprados');
    end if;
  elsif tg_table_name = 'people' then
    if new.avatar is distinct from old.avatar or new.avatar_path is distinct from old.avatar_path then
      perform public.somar_contador_conquista(new.id, 'avatar');
    end if;
  end if;
  return null;
end;
$$;
create trigger attendances_conquistas_contar after update on public.attendances
  for each row execute function public.conquistas_contar_mudancas();
create trigger date_reactions_conquistas_contar after update or delete on public.date_reactions
  for each row execute function public.conquistas_contar_mudancas();
create trigger pantry_items_conquistas_contar after update on public.pantry_items
  for each row execute function public.conquistas_contar_mudancas();
create trigger people_conquistas_contar after update on public.people
  for each row execute function public.conquistas_contar_mudancas();

-- ---------------------------------------------------------------------------
-- Avaliação depois de cada mudança (por comando, para importações em massa serem rápidas).
-- ---------------------------------------------------------------------------
create or replace function public.conquistas_apos_mudanca()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_ids uuid[];
begin
  case tg_table_name
    when 'people' then
      select array_agg(p.id) into v_ids from public.people p
      where p.household_id in (select household_id from novos);
    when 'households' then
      select array_agg(p.id) into v_ids from public.people p where p.household_id in (select id from novos);
    when 'date_reactions', 'accommodation_reactions', 'cost_item_optins' then
      select array_agg(person_id) into v_ids from novos;
    when 'attendances' then
      select array_agg(p.id) into v_ids from public.people p
      where p.household_id in (select x.household_id from public.people x where x.id in (select person_id from novos));
    when 'accommodations', 'meeting_points' then
      select array_agg(created_by) into v_ids from novos;
    when 'pantry_items' then
      select array_agg(x) into v_ids from (select created_by as x from novos union select updated_by from novos) t;
    when 'fund_transactions', 'pix_checkouts', 'deposit_plans', 'travel_times' then
      select array_agg(p.id) into v_ids from public.people p where p.household_id in (select household_id from novos);
    when 'chat_messages' then
      select array_agg(x) into v_ids from (select author_person_id as x from novos union select resolved_by from novos) t;
    when 'chat_mentions' then
      select array_agg(c.author_person_id) into v_ids
      from public.chat_messages c where c.id in (select message_id from novos);
    when 'events' then
      select array_agg(id) into v_ids from public.people where user_id is not null and status = 'approved';
    else
      return null;
  end case;
  perform public.avaliar_conquistas_de(v_ids);
  return null;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'people', 'date_reactions', 'accommodation_reactions', 'attendances', 'pantry_items',
    'fund_transactions', 'travel_times', 'chat_messages'
  ] loop
    execute format(
      'create trigger %1$s_conquistas_ins after insert on public.%1$s referencing new table as novos
         for each statement execute function public.conquistas_apos_mudanca()', t);
    execute format(
      'create trigger %1$s_conquistas_upd after update on public.%1$s referencing new table as novos
         for each statement execute function public.conquistas_apos_mudanca()', t);
  end loop;
  foreach t in array array['accommodations', 'cost_item_optins', 'deposit_plans', 'meeting_points', 'chat_mentions'] loop
    execute format(
      'create trigger %1$s_conquistas_ins after insert on public.%1$s referencing new table as novos
         for each statement execute function public.conquistas_apos_mudanca()', t);
  end loop;
  foreach t in array array['households', 'pix_checkouts', 'events'] loop
    execute format(
      'create trigger %1$s_conquistas_upd after update on public.%1$s referencing new table as novos
         for each statement execute function public.conquistas_apos_mudanca()', t);
  end loop;
end;
$$;

-- Quem já usava o site ganha o que já tinha feito (sem encher o sino).
select public.avaliar_conquistas_de(
  array(select id from public.people where user_id is not null and status = 'approved'),
  true
);
