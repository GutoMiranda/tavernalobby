-- Família entre quem já tem cadastro (pedido do dono em 09/12/2026, decisão 134).
-- Antes, para juntar um casal em que os dois já tinham conta, cada um criava o outro como
-- dependente: surgiam pessoas a mais nas contagens e o aceite falhava. Agora:
--   1) A escolhe B na lista de membros e diz o parentesco ("cônjuge", "filha"…);
--   2) B recebe o pedido (aviso + Minha família) e aceita ou recusa;
--   3) ao aceitar, as pessoas do núcleo de B passam para o núcleo de A, sem criar ninguém.
-- O dinheiro do núcleo de B (lançamentos e Pix do Baú, planos de depósito) vai
-- junto para o núcleo novo: nada é apagado. O núcleo antigo, já vazio, é removido.

create table public.family_links (
  id uuid primary key default gen_random_uuid(),
  from_person_id uuid not null references public.people (id) on delete cascade,
  to_person_id uuid not null references public.people (id) on delete cascade,
  relationship text check (relationship is null or char_length(relationship) between 1 and 40),
  status text not null default 'pendente' check (status in ('pendente', 'aceito', 'recusado', 'cancelado')),
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  constraint family_links_outra_pessoa check (from_person_id <> to_person_id)
);
-- Um pedido pendente por dupla, em qualquer sentido.
create unique index family_links_um_pendente
  on public.family_links (least(from_person_id, to_person_id), greatest(from_person_id, to_person_id))
  where status = 'pendente';

alter table public.family_links enable row level security;
grant select on public.family_links to authenticated;
create policy family_links_select on public.family_links for select to authenticated
  using (
    (select public.is_approved())
    and (from_person_id = (select public.current_person_id()) or to_person_id = (select public.current_person_id()))
  );
-- Ninguém grava direto: só pelas funções abaixo.

-- A chama B (que já tem cadastro) para a família.
create or replace function public.pedir_vinculo_familia(p_para uuid, p_parentesco text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_eu public.people%rowtype;
  v_alvo public.people%rowtype;
  v_parentesco text := nullif(btrim(coalesce(p_parentesco, '')), '');
  v_id uuid;
begin
  select * into v_eu from public.people where user_id = auth.uid();
  if not found or v_eu.status <> 'approved' then
    perform public.raise_forbidden('Só membros aprovados chamam alguém para a família.');
  end if;
  select * into v_alvo from public.people where id = p_para;
  if not found or v_alvo.user_id is null or v_alvo.status <> 'approved' then
    raise exception 'Escolha um membro da taverna que já tenha cadastro.' using errcode = '22023';
  end if;
  if v_alvo.household_id = v_eu.household_id then
    raise exception '% já é da sua família.', v_alvo.name using errcode = '22023';
  end if;
  if char_length(coalesce(v_parentesco, '')) > 40 then
    raise exception 'O parentesco pode ter até 40 letras.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.family_links
    where status = 'pendente' and from_person_id = v_alvo.id and to_person_id = v_eu.id
  ) then
    raise exception '% já chamou você para a família dela(e). Aceite o pedido em Minha família.', v_alvo.name
      using errcode = '22023';
  end if;
  if exists (
    select 1 from public.family_links
    where status = 'pendente' and from_person_id = v_eu.id and to_person_id = v_alvo.id
  ) then
    raise exception 'Você já chamou %. Falta a pessoa aceitar.', v_alvo.name using errcode = '22023';
  end if;

  insert into public.family_links (from_person_id, to_person_id, relationship)
  values (v_eu.id, v_alvo.id, v_parentesco)
  returning id into v_id;

  insert into public.notifications (recipient_person_id, kind, message, link, actor_person_id)
  values (
    v_alvo.id, 'familia_pedido',
    format('%s chamou você para a família%s. Aceite ou recuse em Minha família.',
      v_eu.name, case when v_parentesco is null then '' else format(' (como %s)', v_parentesco) end),
    '/familia#pedidos', v_eu.id
  );
  return v_id;
end;
$$;

-- Quem fez o pedido desiste dele.
create or replace function public.cancelar_vinculo_familia(p_pedido uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.family_links set status = 'cancelado', answered_at = now()
  where id = p_pedido and status = 'pendente' and from_person_id = public.current_person_id();
  if not found then
    raise exception 'Pedido não encontrado.' using errcode = 'P0002';
  end if;
end;
$$;

-- B aceita (junta as famílias) ou recusa.
create or replace function public.responder_vinculo_familia(p_pedido uuid, p_aceitar boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_pedido public.family_links%rowtype;
  v_eu public.people%rowtype;
  v_de public.people%rowtype;
  v_antigo uuid;
  v_novo uuid;
begin
  select * into v_eu from public.people where user_id = auth.uid();
  if not found or v_eu.status <> 'approved' then
    perform public.raise_forbidden('Só membros aprovados respondem pedidos de família.');
  end if;
  select * into v_pedido from public.family_links
  where id = p_pedido and to_person_id = v_eu.id and status = 'pendente'
  for update;
  if not found then
    raise exception 'Pedido não encontrado ou já respondido.' using errcode = 'P0002';
  end if;
  select * into v_de from public.people where id = v_pedido.from_person_id;

  if not p_aceitar then
    update public.family_links set status = 'recusado', answered_at = now() where id = v_pedido.id;
    insert into public.notifications (recipient_person_id, kind, message, link, actor_person_id)
    values (v_de.id, 'familia_resposta', format('%s recusou o pedido de família.', v_eu.name), '/familia', v_eu.id);
    return;
  end if;

  v_antigo := v_eu.household_id;
  v_novo := v_de.household_id;
  if v_antigo = v_novo then
    update public.family_links set status = 'aceito', answered_at = now() where id = v_pedido.id;
    return;
  end if;

  -- O dinheiro e os dados do núcleo vão junto (nada é apagado).
  update public.fund_transactions set household_id = v_novo where household_id = v_antigo;
  update public.pix_checkouts set household_id = v_novo where household_id = v_antigo;
  -- Plano de depósito: se os dois núcleos tinham plano no mesmo baú, fica o do núcleo que recebe.
  update public.deposit_plans d set household_id = v_novo
  where d.household_id = v_antigo
    and not exists (select 1 from public.deposit_plans x where x.fund_id = d.fund_id and x.household_id = v_novo);
  delete from public.deposit_plans where household_id = v_antigo;
  -- Tempos de viagem são recalculados a partir do ponto de saída do núcleo que recebe.
  delete from public.travel_times where household_id = v_antigo;

  update public.people set household_id = v_novo where household_id = v_antigo;
  update public.people set relationship = v_pedido.relationship
  where id = v_eu.id and v_pedido.relationship is not null;
  delete from public.households where id = v_antigo;

  update public.family_links set status = 'aceito', answered_at = now() where id = v_pedido.id;
  -- Outros pedidos pendentes entre quem agora é da mesma família perdem o sentido.
  update public.family_links f set status = 'cancelado', answered_at = now()
  where f.status = 'pendente'
    and exists (select 1 from public.people a where a.id = f.from_person_id and a.household_id = v_novo)
    and exists (select 1 from public.people b where b.id = f.to_person_id and b.household_id = v_novo);

  insert into public.notifications (recipient_person_id, kind, message, link, actor_person_id)
  values (v_de.id, 'familia_resposta', format('%s aceitou e agora é da sua família.', v_eu.name), '/familia', v_eu.id);
end;
$$;

revoke execute on function
  public.pedir_vinculo_familia(uuid, text),
  public.cancelar_vinculo_familia(uuid),
  public.responder_vinculo_familia(uuid, boolean)
from public, anon;
grant execute on function
  public.pedir_vinculo_familia(uuid, text),
  public.cancelar_vinculo_familia(uuid),
  public.responder_vinculo_familia(uuid, boolean)
to authenticated;
