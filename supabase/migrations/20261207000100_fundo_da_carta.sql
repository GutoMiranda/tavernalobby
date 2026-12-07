-- Fundo próprio na carta da aventura (pedido do dono em 07/12/2026).
-- Opcional: sem imagem enviada, a carta continua com a cena da fase desenhada pelo site.
-- Bucket privado: só membros aprovados veem, por URL assinada. Caminho: <id da aventura>/<arquivo>.webp
alter table public.events
  add column cover_path text check (cover_path is null or cover_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.webp$');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fundos-aventura', 'fundos-aventura', false, 2097152, array['image/webp'])
on conflict (id) do nothing;

create policy fundos_aventura_select on storage.objects for select to authenticated
  using (bucket_id = 'fundos-aventura' and (select public.is_approved()));

-- Só quem edita aventuras envia, e sempre na pasta de uma aventura que existe.
create policy fundos_aventura_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'fundos-aventura'
    and (select public.pode('aventura', 'editar'))
    and exists (select 1 from public.events e where e.id::text = (storage.foldername(objects.name))[1])
  );

create policy fundos_aventura_delete on storage.objects for delete to authenticated
  using (bucket_id = 'fundos-aventura' and (select public.pode('aventura', 'editar')));
