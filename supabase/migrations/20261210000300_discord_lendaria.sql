-- Aviso no Discord quando alguém ganha uma conquista lendária (ligado por padrão e para quem já configurou).
alter table public.discord_config alter column enabled_kinds set default array[
  'pedido_entrada', 'membro_aprovado', 'nova_aventura', 'deposito', 'meta_batida', 'nova_estalagem',
  'estalagem_definida', 'estalagem_disponibilidade', 'data_definida', 'voto_data', 'voto_estalagem', 'presenca',
  'conquista_lendaria'
];
update public.discord_config
  set enabled_kinds = array_append(enabled_kinds, 'conquista_lendaria')
  where not ('conquista_lendaria' = any (enabled_kinds));

-- O servidor (chave secreta) lê as conquistas para montar o aviso.
grant select on public.person_achievements, public.achievements to service_role;
