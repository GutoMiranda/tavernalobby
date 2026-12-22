-- Karaokê da Taverna (decisão 159): a nota fica 15 segundos na TV, em vez de 10. O suspense segue com 6.
-- Mesmas funções da migração 40; só mudam os tempos (16 -> 21 e 10 -> 15).

create or replace function public.karaoke_nota_json(e public.karaoke_entries)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'robo', e.robot_score, 'gostei', v.sim, 'nao_gostei', v.nao, 'ajuste', a.pontos,
    -- Sem o case, greatest(0, null) viraria nota zero.
    'final', case when e.robot_score is not null then least(100, greatest(0, e.robot_score + a.pontos)) end
  )
  from (
    select count(*) filter (where liked) as sim, count(*) filter (where not liked) as nao
    from public.karaoke_votes where entry_id = e.id
  ) v
  cross join lateral (
    select coalesce(round((v.sim - v.nao) * 15.0 / nullif(v.sim + v.nao, 0)), 0)::integer as pontos
  ) a
  where e.status = 'cantada' or (e.status = 'veredito' and e.verdict_until <= now() + interval '15 seconds');
$$;

create or replace function public.karaoke_tv_evento(p_token_hash text, p_evento text, p_entry uuid)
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
      update public.karaoke_entries set status = 'veredito', ended_at = now(), verdict_until = now() + interval '21 seconds'
      where id = p_entry and night_id = v_noite and status = 'cantando';
    elsif p_evento = 'seguir' then
      -- OK no controle depois da nota: não espera o resto do tempo.
      update public.karaoke_entries set verdict_until = now()
      where id = p_entry and night_id = v_noite and status = 'veredito'
        and verdict_until <= now() + interval '15 seconds';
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

create or replace function public.karaoke_votar(p_entry uuid, p_gostei boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  n public.karaoke_nights := public.karaoke_exigir_noite();
  v_eu uuid := public.current_person_id();
  e public.karaoke_entries;
begin
  select * into e from public.karaoke_entries
  where id = p_entry and night_id = n.id
    and (status = 'cantando' or (status = 'veredito' and verdict_until > now() + interval '15 seconds'));
  if not found then
    raise exception 'A votação desta música já fechou.' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(e.singers) s where (s.value ->> 'pessoa_id')::uuid = v_eu) then
    perform public.raise_forbidden('Quem está no palco não vota em si mesmo.');
  end if;
  insert into public.karaoke_votes (entry_id, person_id, liked) values (e.id, v_eu, p_gostei)
  on conflict (entry_id, person_id) do update set liked = excluded.liked;
  update public.karaoke_nights set last_activity_at = now() where id = n.id;
end;
$$;
