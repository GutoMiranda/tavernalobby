-- Estalagem indisponível (pedido do Gus em 09/12).
-- Quem tem a nova permissão "Disponibilidade das estalagens" (área 'disponibilidade', só o Mestre por padrão,
-- fora das permissões padrão de quem entra) marca que a data não está mais disponível no anúncio e desmarca
-- quando ela volta. Enquanto indisponível, as curtidas dela não contam (o site as ignora) e ninguém reage a ela;
-- os votos antigos ficam guardados e voltam a contar quando ela volta a ser opção.
-- Não há checagem automática: Booking e Airbnb não oferecem consulta de disponibilidade para apps comuns.

alter table public.accommodations
  add column unavailable_since timestamptz,
  add column unavailable_by uuid references public.people (id) on delete set null,
  add column available_again_at timestamptz;

comment on column public.accommodations.unavailable_since is 'Quando foi marcada como indisponível (null = disponível).';
comment on column public.accommodations.available_again_at is 'Quando voltou a ser opção (para mostrar o aviso por alguns dias).';

-- Nova área de permissão.
alter table public.person_permissions drop constraint person_permissions_area_check;
alter table public.person_permissions add constraint person_permissions_area_check check (
  area in (
    'aventura', 'datas', 'estalagens', 'decisao', 'disponibilidade', 'presenca', 'armazem', 'custos', 'bau',
    'membros', 'chat', 'permissoes'
  )
);

create or replace function public.minhas_permissoes()
returns table (area text, ver boolean, editar boolean, excluir boolean)
language sql stable security definer set search_path = ''
as $$
  select a.area, public.pode(a.area, 'ver'), public.pode(a.area, 'editar'), public.pode(a.area, 'excluir')
  from unnest(array[
    'aventura', 'datas', 'estalagens', 'decisao', 'disponibilidade', 'presenca', 'armazem', 'custos', 'bau',
    'membros', 'chat', 'permissoes'
  ]) as a(area)
  where public.is_approved();
$$;

-- Só quem tem a permissão muda a disponibilidade (editar a estalagem não basta). O servidor (sem usuário) passa.
create or replace function public.guard_disponibilidade_estalagem()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (new.unavailable_since is distinct from old.unavailable_since
      or new.unavailable_by is distinct from old.unavailable_by
      or new.available_again_at is distinct from old.available_again_at)
     and auth.uid() is not null
     and not public.pode('disponibilidade', 'editar') then
    perform public.raise_forbidden('Só quem tem a permissão "Disponibilidade das estalagens" marca se ela está disponível.');
  end if;
  return new;
end;
$$;
create trigger accommodations_guard_disponibilidade before update on public.accommodations
  for each row execute function public.guard_disponibilidade_estalagem();

-- Nova estalagem sempre entra disponível.
create or replace function public.accommodations_nova_disponivel()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.unavailable_since := null;
  new.unavailable_by := null;
  new.available_again_at := null;
  return new;
end;
$$;
create trigger accommodations_nova_disponivel before insert on public.accommodations
  for each row execute function public.accommodations_nova_disponivel();

-- Indisponível: ninguém curte nem troca a reação (tirar a própria reação continua valendo).
create or replace function public.guard_curtida_indisponivel()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (
    select 1 from public.accommodations where id = new.accommodation_id and unavailable_since is not null
  ) then
    raise exception 'Esta estalagem está indisponível: as curtidas dela não contam até voltar a ser opção.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger accommodation_reactions_indisponivel before insert or update on public.accommodation_reactions
  for each row execute function public.guard_curtida_indisponivel();

-- Marca ou desmarca. Avisa no sino quem curtiu. Devolve 'indisponivel', 'disponivel' ou 'sem_mudanca'.
create or replace function public.set_accommodation_availability(p_accommodation_id uuid, p_available boolean)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_est public.accommodations;
  v_escolhida uuid;
  v_eu uuid := public.current_person_id();
begin
  if not public.pode('disponibilidade', 'editar') then
    perform public.raise_forbidden('Só quem tem a permissão "Disponibilidade das estalagens" marca se ela está disponível.');
  end if;
  select * into v_est from public.accommodations where id = p_accommodation_id for update;
  if not found then
    raise exception 'Estalagem não encontrada.' using errcode = 'P0002';
  end if;
  select chosen_accommodation_id into v_escolhida from public.events where id = v_est.event_id;

  if p_available then
    if v_est.unavailable_since is null then
      return 'sem_mudanca';
    end if;
    update public.accommodations
      set unavailable_since = null, unavailable_by = null, available_again_at = now()
      where id = p_accommodation_id;
  else
    if v_est.unavailable_since is not null then
      return 'sem_mudanca';
    end if;
    if v_escolhida = p_accommodation_id then
      raise exception 'Esta é a estalagem definida. Desfaça a decisão antes de marcá-la como indisponível.'
        using errcode = '22023';
    end if;
    update public.accommodations
      set unavailable_since = now(), unavailable_by = v_eu, available_again_at = null
      where id = p_accommodation_id;
  end if;

  insert into public.notifications (recipient_person_id, kind, message, link)
  select r.person_id,
         case when p_available then 'estalagem_disponivel' else 'estalagem_indisponivel' end,
         case when p_available
           then format('A estalagem "%s", que você curtiu, voltou a ser opção. Sua curtida volta a contar.', v_est.name)
           else format('A estalagem "%s", que você curtiu, não está mais disponível nas datas. Sua curtida não conta por enquanto.', v_est.name)
         end,
         format('/aventuras/%s/estalagens', v_est.event_id)
  from public.accommodation_reactions r
  join public.people p on p.id = r.person_id and p.status = 'approved'
  where r.accommodation_id = p_accommodation_id
    and r.value = 1
    and r.person_id is distinct from v_eu;

  return case when p_available then 'disponivel' else 'indisponivel' end;
end;
$$;

revoke execute on function public.set_accommodation_availability(uuid, boolean) from public, anon;
grant execute on function public.set_accommodation_availability(uuid, boolean) to authenticated;
revoke execute on function public.guard_disponibilidade_estalagem() from public, anon, authenticated;
revoke execute on function public.guard_curtida_indisponivel() from public, anon, authenticated;

-- Aviso no Discord ligado para quem já configurou (e no padrão).
alter table public.discord_config alter column enabled_kinds set default array[
  'pedido_entrada', 'membro_aprovado', 'nova_aventura', 'deposito', 'meta_batida', 'nova_estalagem',
  'estalagem_definida', 'estalagem_disponibilidade', 'data_definida', 'voto_data', 'voto_estalagem', 'presenca'
];
update public.discord_config
  set enabled_kinds = array_append(enabled_kinds, 'estalagem_disponibilidade')
  where not ('estalagem_disponibilidade' = any (enabled_kinds));
