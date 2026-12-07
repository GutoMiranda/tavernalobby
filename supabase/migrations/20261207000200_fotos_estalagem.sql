-- Fotos enviadas para a estalagem (pedido do dono em 07/12/2026).
-- Alternativa ao "Preencher pelo link" quando o site do anúncio bloqueia robôs (como o Booking).
-- Bucket público: a URL entra em accommodations.photos como qualquer outro link de foto, e o nome
-- do arquivo é um UUID impossível de adivinhar. São fotos de anúncios, que já são públicas.
-- Ninguém lista o bucket sem estar aprovado. Caminho: <id da aventura>/<uuid>.webp
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos-estalagem', 'fotos-estalagem', true, 2097152, array['image/webp'])
on conflict (id) do nothing;

create policy fotos_estalagem_select on storage.objects for select to authenticated
  using (bucket_id = 'fotos-estalagem' and (select public.is_approved()));

-- Qualquer aprovado envia (como qualquer aprovado sugere estalagem), sempre na pasta de uma aventura que existe.
create policy fotos_estalagem_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'fotos-estalagem'
    and (select public.is_approved())
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.webp$'
    and exists (select 1 from public.events e where e.id::text = (storage.foldername(objects.name))[1])
  );

-- Apaga quem enviou ou quem pode editar/excluir estalagens.
create policy fotos_estalagem_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'fotos-estalagem'
    and (select public.is_approved())
    and (
      owner = (select auth.uid())
      or (select public.pode('estalagens', 'editar'))
      or (select public.pode('estalagens', 'excluir'))
    )
  );
