-- Permissões padrão de quem entra na taverna (pedido do Gus em 07/12).
-- Ao ser aprovado (pedido pendente ou antes recusado), o membro novo já recebe:
--   Aventuras, Datas, Estalagens, Presença, Armazém, Membros e Chat: ver e editar.
--   Custos e Baú: só ver.
--   Decidir a estalagem e Permissões: nada. Nenhum "excluir".
-- Não mexe em quem já é membro, em quem é desbanido (banido -> aprovado) nem no Mestre.
-- Depois da entrada, o Mestre ou quem edita Permissões ajusta pessoa a pessoa, como antes.

create or replace function public.permissoes_padrao()
returns table (area text, can_view boolean, can_edit boolean, can_delete boolean)
language sql immutable set search_path = ''
as $$
  values
    ('aventura',   true, true,  false),
    ('datas',      true, true,  false),
    ('estalagens', true, true,  false),
    ('presenca',   true, true,  false),
    ('armazem',    true, true,  false),
    ('custos',     true, false, false),
    ('bau',        true, false, false),
    ('membros',    true, true,  false),
    ('chat',       true, true,  false);
$$;

create or replace function public.people_permissoes_ao_aprovar()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.person_permissions (person_id, area, can_view, can_edit, can_delete, updated_by)
  select new.id, d.area, d.can_view, d.can_edit, d.can_delete, new.approved_by
  from public.permissoes_padrao() d
  on conflict (person_id, area) do nothing;
  return new;
end;
$$;

revoke execute on function public.people_permissoes_ao_aprovar() from public, anon, authenticated;

create trigger people_permissoes_ao_aprovar
  after update of status on public.people
  for each row
  when (
    new.status = 'approved'
    and old.status in ('pending', 'rejected')
    and new.user_id is not null
    and not new.is_admin
  )
  execute function public.people_permissoes_ao_aprovar();
