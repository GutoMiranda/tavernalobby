-- Nomes de membros e núcleos (pedido do dono em 09/12/2026).
-- 1) No primeiro acesso (ainda aguardando aprovação), a pessoa informa como o grupo a chama e o nome da família.
--    Antes, o nome vinha do Google ou do e-mail (ex.: "xandgamer01", "Família de priscila-arauj").
-- 2) Quem tem "editar" em Membros (o Mestre, por padrão) corrige o nome de qualquer membro e do núcleo dele.

-- Nome válido: sem espaços nas pontas, de 1 a 80 letras.
create or replace function public.nome_valido(p_nome text, p_rotulo text)
returns text
language plpgsql immutable set search_path = ''
as $$
declare
  v text := btrim(coalesce(p_nome, ''));
begin
  if v = '' then
    raise exception '% não pode ficar vazio.', p_rotulo using errcode = '22023';
  end if;
  if char_length(v) > 80 then
    raise exception '% pode ter até 80 letras.', p_rotulo using errcode = '22023';
  end if;
  return v;
end;
$$;

-- A própria pessoa (aguardando ou aprovada; nunca banida ou recusada) define seu nome e o do seu núcleo.
create or replace function public.set_my_names(p_nome text, p_nucleo text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_eu public.people%rowtype;
begin
  select * into v_eu from public.people where user_id = auth.uid();
  if not found or v_eu.status not in ('pending', 'approved') then
    perform public.raise_forbidden('Só quem está entrando ou já é da taverna muda o próprio nome.');
  end if;
  update public.people set name = public.nome_valido(p_nome, 'Seu nome') where id = v_eu.id;
  update public.households set name = public.nome_valido(p_nucleo, 'O nome da família') where id = v_eu.household_id;
end;
$$;

-- Quem tem "editar" em Membros corrige o nome de um membro com login e o nome do núcleo dele.
create or replace function public.rename_member(p_person_id uuid, p_nome text, p_nucleo text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_household uuid;
begin
  if not public.pode('membros', 'editar') then
    perform public.raise_forbidden('Só o Mestre da Taverna ou quem tem permissão em Membros corrige nomes.');
  end if;
  update public.people set name = public.nome_valido(p_nome, 'O nome')
  where id = p_person_id and user_id is not null
  returning household_id into v_household;
  if v_household is null then
    raise exception 'Membro não encontrado.' using errcode = 'P0002';
  end if;
  update public.households set name = public.nome_valido(p_nucleo, 'O nome da família') where id = v_household;
end;
$$;

revoke execute on function public.nome_valido(text, text) from public, anon;
revoke execute on function public.set_my_names(text, text) from public, anon;
revoke execute on function public.rename_member(uuid, text, text) from public, anon;
grant execute on function public.set_my_names(text, text) to authenticated;
grant execute on function public.rename_member(uuid, text, text) to authenticated;
