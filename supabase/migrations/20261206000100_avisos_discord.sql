-- Avisos no Discord: o que avisar na hora, de quantos em quantos dias mandar o resumo e
-- registro do que já foi enviado (para não repetir o mesmo aviso).

create table public.discord_config (
  id boolean primary key default true check (id),
  -- Tipos de aviso ligados (ver src/lib/discord/tipos.ts). Todos ligados no começo.
  enabled_kinds text[] not null default array[
    'pedido_entrada', 'membro_aprovado', 'nova_aventura', 'deposito', 'meta_batida',
    'nova_estalagem', 'estalagem_definida', 'data_definida', 'voto_data', 'voto_estalagem', 'presenca'
  ],
  -- Resumo a cada N dias (0 = desligado).
  summary_every_days integer not null default 7 check (summary_every_days between 0 and 60),
  summary_last_sent_at timestamptz,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.people (id) on delete set null
);
insert into public.discord_config (id) values (true);

alter table public.discord_config enable row level security;
revoke all on public.discord_config from anon, authenticated;
grant select, update (enabled_kinds, summary_every_days, updated_at, updated_by) on public.discord_config to authenticated;
create policy discord_config_select on public.discord_config for select to authenticated
  using ((select public.is_admin()));
create policy discord_config_update on public.discord_config for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Avisos já enviados (chave única por acontecimento). Só o servidor usa.
create table public.discord_sent (
  key text primary key,
  sent_at timestamptz not null default now()
);
alter table public.discord_sent enable row level security;
revoke all on public.discord_sent from anon, authenticated;

-- O servidor (chave secreta) monta os avisos e o resumo lendo as tabelas fora do RLS,
-- com as mesmas contas das telas. Deixamos o acesso de leitura explícito.
grant select on all tables in schema public to service_role;
grant select, update on public.discord_config to service_role;
grant select, insert, delete on public.discord_sent to service_role;
