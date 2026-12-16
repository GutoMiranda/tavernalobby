-- Primeiras receitas do caderno (enviadas pelo Gus em 15/12), padronizadas para a lista de compras:
-- medidas caseiras viraram unidades de compra (1 xícara de arroz ≈ 200 g; 1 colher de sopa de óleo ≈ 15 mL;
-- 1 colher de sopa de manteiga ≈ 15 g; 1 dente de alho ≈ 5 g). Água não entra (não se compra).
-- Só insere se ainda não houver receita com o mesmo nome; o autor é o Mestre.

do $$
declare
  v_mestre uuid := (select id from public.people where is_admin order by created_at limit 1);
  v_id uuid;
begin
  -- 1. Salada de batata com ovo e maionese caseira (rende 4, pelo 1/2 kg de batata).
  if not exists (select 1 from public.recipes where name = 'Salada de batata com ovo e maionese') then
    insert into public.recipes (name, category, servings, prep_minutes, steps, notes, created_by)
    values (
      'Salada de batata com ovo e maionese', 'Salada', 4, 40,
      E'1. Coloque as batatas e 2 ovos inteiros numa panela grande, cubra com água fria e tempere com sal. Leve ao fogo; quando ferver, abaixe o fogo e cozinhe por 10 minutos. Escorra, descasque os ovos e reserve.\n' ||
      E'2. Maionese caseira: numa vasilha, misture as 2 gemas, o alho, sal, pimenta-do-reino e o suco do limão. Junte o óleo bem aos poucos, sem parar de mexer, até emulsionar e ficar cremoso (ponto de maionese).\n' ||
      E'3. Separe cerca de 1½ xícara da maionese. Junte a cebola, a mostarda, os ovos cozidos picados, sal, pimenta-do-reino e a salsinha e misture.\n' ||
      E'4. Junte as batatas e misture com cuidado. Leve à geladeira antes de servir.',
      'Atalho: troque a maionese caseira (gemas, alho, limão e óleo) por 1½ xícara (cerca de 360 g) de maionese pronta. Os ovos da lista já contam os 2 cozidos e os 2 das gemas.',
      v_mestre
    ) returning id into v_id;
    insert into public.recipe_ingredients (recipe_id, position, name, quantity, unit, category, is_alcoholic, note) values
      (v_id, 0, 'Batata', 500, 'g', 'Hortifrúti', false, 'descascada, em cubos'),
      (v_id, 1, 'Ovo', 2, 'un', 'Hortifrúti', false, 'cozidos e picados'),
      (v_id, 2, 'Ovo', 2, 'un', 'Hortifrúti', false, 'só as gemas, para a maionese'),
      (v_id, 3, 'Cebola', 0.5, 'un', 'Hortifrúti', false, 'ralada'),
      (v_id, 4, 'Salsinha', null, 'maço', 'Hortifrúti', false, 'picada'),
      (v_id, 5, 'Mostarda', null, 'pote', 'Mercearia', false, null),
      (v_id, 6, 'Alho', 10, 'g', 'Hortifrúti', false, '2 dentes, picados'),
      (v_id, 7, 'Limão', 0.5, 'un', 'Hortifrúti', false, 'suco'),
      (v_id, 8, 'Óleo', 500, 'mL', 'Mercearia', false, 'aproximado, para a maionese'),
      (v_id, 9, 'Sal', null, 'kg', 'Mercearia', false, null),
      (v_id, 10, 'Pimenta-do-reino', null, 'pacote', 'Mercearia', false, null);
  end if;

  -- 2. Arroz básico (1 xícara de arroz cru rende cerca de 4 pessoas).
  if not exists (select 1 from public.recipes where name = 'Arroz básico') then
    insert into public.recipes (name, category, servings, prep_minutes, steps, notes, created_by)
    values (
      'Arroz básico', 'Acompanhamento', 4, 25,
      E'1. Numa panela, aqueça o óleo e refogue a cebola e o alho picados.\n' ||
      E'2. Junte o arroz e refogue por alguns minutos. Acrescente 2½ xícaras (cerca de 500 mL) de água quente, o sal e o tempero pronto a gosto.\n' ||
      E'3. Tampe parcialmente e cozinhe em fogo médio por 15 a 20 minutos, até a água secar e os grãos ficarem macios.\n' ||
      E'4. Desligue o fogo, tampe a panela e deixe descansar por 5 minutos. Sirva em seguida.',
      'Proporção: 1 parte de arroz para 2½ de água quente. A receita original dizia 10 porções, mas 1 xícara de arroz cru (cerca de 200 g) serve umas 4 pessoas como acompanhamento.',
      v_mestre
    ) returning id into v_id;
    insert into public.recipe_ingredients (recipe_id, position, name, quantity, unit, category, is_alcoholic, note) values
      (v_id, 0, 'Arroz', 200, 'g', 'Mercearia', false, '1 xícara de chá'),
      (v_id, 1, 'Óleo', 15, 'mL', 'Mercearia', false, '1 colher de sopa'),
      (v_id, 2, 'Cebola', 1, 'un', 'Hortifrúti', false, 'picada'),
      (v_id, 3, 'Alho', null, 'g', 'Hortifrúti', false, 'amassado'),
      (v_id, 4, 'Sal', null, 'kg', 'Mercearia', false, null),
      (v_id, 5, 'Tempero pronto (tipo Sazón)', null, 'sachê', 'Mercearia', false, 'opcional');
  end if;

  -- 3. Molho de tomate para macarrão (rende 3).
  if not exists (select 1 from public.recipes where name = 'Molho de tomate para macarrão') then
    insert into public.recipes (name, category, servings, prep_minutes, steps, notes, created_by)
    values (
      'Molho de tomate para macarrão', 'Molho', 3, 50,
      E'1. Separe todos os ingredientes.\n' ||
      E'2. Coloque o tomate, a manteiga, a cebola inteira e o sal numa panela e cozinhe sem tampa em fogo bem baixo. Mexa de vez em quando com colher de pau, amassando os pedaços grandes de tomate.\n' ||
      E'3. O molho fica pronto em cerca de 30 minutos, quando engrossar e a gordura subir à superfície.\n' ||
      E'4. Tire a cebola, passe o molho para uma vasilha e misture com a massa. Sirva com parmesão ralado na hora.',
      'Use manteiga (margarina não serve). Sem tomate em lata: 1 kg de tomate italiano fresco e maduro, sem pele e sem sementes, por lata. A massa não está nesta receita.',
      v_mestre
    ) returning id into v_id;
    insert into public.recipe_ingredients (recipe_id, position, name, quantity, unit, category, is_alcoholic, note) values
      (v_id, 0, 'Tomate italiano pelado', 1, 'lata', 'Mercearia', false, 'lata de 400 g'),
      (v_id, 1, 'Manteiga', 75, 'g', 'Padaria e café da manhã', false, '5 colheres de sopa'),
      (v_id, 2, 'Cebola', 1, 'un', 'Hortifrúti', false, 'média, inteira e sem casca'),
      (v_id, 3, 'Sal', null, 'kg', 'Mercearia', false, null),
      (v_id, 4, 'Queijo parmesão', null, 'g', 'Mercearia', false, 'ralado na hora, para servir');
  end if;
end;
$$;
