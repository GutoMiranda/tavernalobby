-- Receitas escolhidas pelo Gus em 16/12 para o caderno, escritas e padronizadas em unidades de compra
-- (mesmas regras da migração 36). Só insere se ainda não houver receita com o mesmo nome; autor: o Mestre.

do $$
declare
  v_mestre uuid := (select id from public.people where is_admin order by created_at limit 1);
  v_id uuid;
begin
  if not exists (select 1 from public.recipes where name = 'Vinagrete') then
    insert into public.recipes (name, category, servings, prep_minutes, steps, notes, created_by)
    values ('Vinagrete', 'Acompanhamento', 10, 20, '1. Pique o tomate (sem as sementes), a cebola e o pimentão em cubinhos e o cheiro-verde bem fino.
2. Misture tudo numa tigela com o vinagre, o azeite, sal e pimenta-do-reino.
3. Deixe na geladeira por pelo menos 15 minutos antes de servir, para pegar o tempero.', 'Clássico do churrasco. Pode trocar parte do vinagre por suco de limão.', v_mestre)
    returning id into v_id;
    insert into public.recipe_ingredients (recipe_id, position, name, quantity, unit, category, is_alcoholic, note) values
      (v_id, 0, 'Tomate', 500, 'g', 'Hortifrúti', false, '4 médios, firmes'),
      (v_id, 1, 'Cebola', 1, 'un', 'Hortifrúti', false, 'grande'),
      (v_id, 2, 'Pimentão verde', 1, 'un', 'Hortifrúti', false, null),
      (v_id, 3, 'Cheiro-verde', 0.5, 'maço', 'Hortifrúti', false, null),
      (v_id, 4, 'Vinagre', 60, 'mL', 'Mercearia', false, null),
      (v_id, 5, 'Azeite', 60, 'mL', 'Mercearia', false, null),
      (v_id, 6, 'Sal', null, 'kg', 'Mercearia', false, null),
      (v_id, 7, 'Pimenta-do-reino', null, 'pacote', 'Mercearia', false, null);
  end if;
  if not exists (select 1 from public.recipes where name = 'Strogonoff de carne') then
    insert into public.recipes (name, category, servings, prep_minutes, steps, notes, created_by)
    values ('Strogonoff de carne', 'Prato principal', 6, 40, '1. Tempere a carne em tiras com sal e pimenta-do-reino.
2. Numa panela grande, aqueça o óleo com a manteiga e doure a carne em partes, sem amontoar. Reserve.
3. Na mesma panela, refogue a cebola e o alho. Volte a carne, junte o ketchup, a mostarda e o champignon e cozinhe por 5 minutos.
4. Desligue o fogo e misture o creme de leite. Acerte o sal e sirva com arroz e batata palha.', 'Arroz e batata palha não estão nesta receita. O champignon é opcional.', v_mestre)
    returning id into v_id;
    insert into public.recipe_ingredients (recipe_id, position, name, quantity, unit, category, is_alcoholic, note) values
      (v_id, 0, 'Alcatra', 1, 'kg', 'Carnes', false, 'em tiras (ou patinho/filé)'),
      (v_id, 1, 'Cebola', 1, 'un', 'Hortifrúti', false, 'picada'),
      (v_id, 2, 'Alho', 10, 'g', 'Hortifrúti', false, '2 dentes'),
      (v_id, 3, 'Manteiga', 30, 'g', 'Padaria e café da manhã', false, null),
      (v_id, 4, 'Óleo', 30, 'mL', 'Mercearia', false, null),
      (v_id, 5, 'Ketchup', 0.25, 'pote', 'Mercearia', false, 'cerca de 4 colheres de sopa'),
      (v_id, 6, 'Mostarda', 0.25, 'pote', 'Mercearia', false, 'cerca de 2 colheres de sopa'),
      (v_id, 7, 'Champignon', 1, 'vidro', 'Mercearia', false, 'fatiado, opcional'),
      (v_id, 8, 'Creme de leite', 2, 'caixa', 'Mercearia', false, 'caixinha de 200 g'),
      (v_id, 9, 'Sal', null, 'kg', 'Mercearia', false, null),
      (v_id, 10, 'Pimenta-do-reino', null, 'pacote', 'Mercearia', false, null);
  end if;
  if not exists (select 1 from public.recipes where name = 'Salada verde') then
    insert into public.recipes (name, category, servings, prep_minutes, steps, notes, created_by)
    values ('Salada verde', 'Salada', 10, 15, '1. Lave e seque bem as folhas e rasgue com as mãos.
2. Corte o pepino em rodelas finas.
3. Na hora de servir, tempere com azeite, suco de limão e sal.', 'Tempere só na hora de servir para as folhas não murcharem.', v_mestre)
    returning id into v_id;
    insert into public.recipe_ingredients (recipe_id, position, name, quantity, unit, category, is_alcoholic, note) values
      (v_id, 0, 'Alface', 2, 'un', 'Hortifrúti', false, 'pé, crespa ou americana'),
      (v_id, 1, 'Rúcula', 1, 'maço', 'Hortifrúti', false, null),
      (v_id, 2, 'Pepino', 2, 'un', 'Hortifrúti', false, null),
      (v_id, 3, 'Azeite', 40, 'mL', 'Mercearia', false, null),
      (v_id, 4, 'Limão', 1, 'un', 'Hortifrúti', false, 'suco'),
      (v_id, 5, 'Sal', null, 'kg', 'Mercearia', false, null);
  end if;
  if not exists (select 1 from public.recipes where name = 'Salada de alface com tomate') then
    insert into public.recipes (name, category, servings, prep_minutes, steps, notes, created_by)
    values ('Salada de alface com tomate', 'Salada', 10, 15, '1. Lave e seque a alface e rasgue com as mãos.
2. Corte o tomate em gomos e a cebola em rodelas finas.
3. Monte numa travessa e tempere na hora com azeite, vinagre e sal.', null, v_mestre)
    returning id into v_id;
    insert into public.recipe_ingredients (recipe_id, position, name, quantity, unit, category, is_alcoholic, note) values
      (v_id, 0, 'Alface', 1, 'un', 'Hortifrúti', false, 'pé'),
      (v_id, 1, 'Tomate', 500, 'g', 'Hortifrúti', false, '4 médios'),
      (v_id, 2, 'Cebola', 1, 'un', 'Hortifrúti', false, 'de preferência roxa'),
      (v_id, 3, 'Azeite', 40, 'mL', 'Mercearia', false, null),
      (v_id, 4, 'Vinagre', 20, 'mL', 'Mercearia', false, null),
      (v_id, 5, 'Sal', null, 'kg', 'Mercearia', false, null);
  end if;
  if not exists (select 1 from public.recipes where name = 'Salada de repolho, cenoura e milho (sem tomate)') then
    insert into public.recipes (name, category, servings, prep_minutes, steps, notes, created_by)
    values ('Salada de repolho, cenoura e milho (sem tomate)', 'Salada', 10, 20, '1. Fatie o repolho bem fino e rale a cenoura.
2. Escorra o milho.
3. Misture tudo e tempere com azeite, suco de limão e sal. Pode ficar pronta antes, na geladeira.', 'Aguenta bem pronta na geladeira, boa para levar ao churrasco.', v_mestre)
    returning id into v_id;
    insert into public.recipe_ingredients (recipe_id, position, name, quantity, unit, category, is_alcoholic, note) values
      (v_id, 0, 'Repolho', 0.5, 'un', 'Hortifrúti', false, 'verde ou roxo'),
      (v_id, 1, 'Cenoura', 3, 'un', 'Hortifrúti', false, 'ralada'),
      (v_id, 2, 'Milho verde', 1, 'lata', 'Mercearia', false, 'escorrido'),
      (v_id, 3, 'Azeite', 40, 'mL', 'Mercearia', false, null),
      (v_id, 4, 'Limão', 1, 'un', 'Hortifrúti', false, 'suco'),
      (v_id, 5, 'Sal', null, 'kg', 'Mercearia', false, null);
  end if;
  if not exists (select 1 from public.recipes where name = 'Salada verde com uva') then
    insert into public.recipes (name, category, servings, prep_minutes, steps, notes, created_by)
    values ('Salada verde com uva', 'Salada', 10, 20, '1. Lave e seque as folhas e rasgue com as mãos.
2. Corte as uvas ao meio e o queijo em cubinhos.
3. Molho: misture o azeite, o suco de limão, o mel e uma pitada de sal.
4. Monte as folhas, espalhe uva e queijo e regue com o molho na hora de servir.', 'Fica ótima com castanha ou nozes picadas por cima (opcional, não estão na lista).', v_mestre)
    returning id into v_id;
    insert into public.recipe_ingredients (recipe_id, position, name, quantity, unit, category, is_alcoholic, note) values
      (v_id, 0, 'Alface', 1, 'un', 'Hortifrúti', false, 'pé, americana'),
      (v_id, 1, 'Rúcula', 1, 'maço', 'Hortifrúti', false, null),
      (v_id, 2, 'Uva verde sem semente', 300, 'g', 'Hortifrúti', false, null),
      (v_id, 3, 'Queijo minas frescal', 200, 'g', 'Padaria e café da manhã', false, null),
      (v_id, 4, 'Azeite', 40, 'mL', 'Mercearia', false, null),
      (v_id, 5, 'Limão', 1, 'un', 'Hortifrúti', false, 'suco'),
      (v_id, 6, 'Mel', 30, 'g', 'Mercearia', false, '2 colheres de sopa'),
      (v_id, 7, 'Sal', null, 'kg', 'Mercearia', false, null);
  end if;
  if not exists (select 1 from public.recipes where name = 'Empadão de frango') then
    insert into public.recipes (name, category, servings, prep_minutes, steps, notes, created_by)
    values ('Empadão de frango', 'Prato principal', 10, 90, '1. Recheio: cozinhe o frango em água com sal por 25 minutos e desfie.
2. Refogue a cebola e o alho no óleo, junte o tomate picado e o frango. Acrescente milho, ervilha, azeitona e cheiro-verde, acerte o sal e desligue. Misture o requeijão e deixe esfriar.
3. Massa: misture a farinha, a manteiga em temperatura ambiente, 2 ovos e uma pitada de sal até desgrudar das mãos.
4. Forre o fundo e as laterais de uma assadeira grande com 2/3 da massa, coloque o recheio e cubra com o resto da massa aberta.
5. Pincele com a gema do último ovo e asse em forno a 200 °C por 35 a 40 minutos, até dourar.', 'Assadeira de cerca de 30 x 20 cm.', v_mestre)
    returning id into v_id;
    insert into public.recipe_ingredients (recipe_id, position, name, quantity, unit, category, is_alcoholic, note) values
      (v_id, 0, 'Peito de frango', 1, 'kg', 'Carnes', false, null),
      (v_id, 1, 'Cebola', 1, 'un', 'Hortifrúti', false, 'picada'),
      (v_id, 2, 'Alho', 10, 'g', 'Hortifrúti', false, '2 dentes'),
      (v_id, 3, 'Óleo', 30, 'mL', 'Mercearia', false, null),
      (v_id, 4, 'Tomate', 200, 'g', 'Hortifrúti', false, 'sem sementes'),
      (v_id, 5, 'Milho verde', 1, 'lata', 'Mercearia', false, 'escorrido'),
      (v_id, 6, 'Ervilha', 1, 'lata', 'Mercearia', false, 'escorrida'),
      (v_id, 7, 'Azeitona verde', 100, 'g', 'Mercearia', false, 'fatiada, opcional'),
      (v_id, 8, 'Cheiro-verde', 0.5, 'maço', 'Hortifrúti', false, null),
      (v_id, 9, 'Requeijão', 1, 'pote', 'Padaria e café da manhã', false, '200 g'),
      (v_id, 10, 'Farinha de trigo', 600, 'g', 'Mercearia', false, 'massa'),
      (v_id, 11, 'Manteiga', 250, 'g', 'Padaria e café da manhã', false, 'massa'),
      (v_id, 12, 'Ovo', 3, 'un', 'Hortifrúti', false, '2 na massa, 1 gema para pincelar'),
      (v_id, 13, 'Sal', null, 'kg', 'Mercearia', false, null);
  end if;
  if not exists (select 1 from public.recipes where name = 'Lasanha à bolonhesa') then
    insert into public.recipes (name, category, servings, prep_minutes, steps, notes, created_by)
    values ('Lasanha à bolonhesa', 'Prato principal', 10, 90, '1. Bolonhesa: refogue a cebola e o alho no óleo, junte a carne moída e frite até perder a cor. Junte o tomate pelado amassado, sal e pimenta-do-reino e cozinhe em fogo baixo por 20 minutos.
2. Molho branco: derreta a manteiga, junte a farinha e mexa 1 minuto. Acrescente o leite aos poucos, mexendo até engrossar. Tempere com sal e noz-moscada.
3. Numa assadeira grande, faça camadas: bolonhesa, massa, presunto, muçarela, molho branco. Repita e termine com bolonhesa, molho branco e parmesão.
4. Cubra com papel-alumínio e asse a 200 °C por 30 minutos. Tire o papel e deixe mais 10 minutos para gratinar.', 'Use massa de lasanha que vai direto ao forno (sem pré-cozimento). Assadeira de cerca de 35 x 25 cm.', v_mestre)
    returning id into v_id;
    insert into public.recipe_ingredients (recipe_id, position, name, quantity, unit, category, is_alcoholic, note) values
      (v_id, 0, 'Massa de lasanha', 1, 'pacote', 'Mercearia', false, '500 g, direto ao forno'),
      (v_id, 1, 'Carne moída', 1, 'kg', 'Carnes', false, 'patinho ou acém'),
      (v_id, 2, 'Tomate italiano pelado', 2, 'lata', 'Mercearia', false, 'lata de 400 g'),
      (v_id, 3, 'Cebola', 1, 'un', 'Hortifrúti', false, 'picada'),
      (v_id, 4, 'Alho', 10, 'g', 'Hortifrúti', false, '2 dentes'),
      (v_id, 5, 'Óleo', 30, 'mL', 'Mercearia', false, null),
      (v_id, 6, 'Presunto', 400, 'g', 'Padaria e café da manhã', false, 'fatiado'),
      (v_id, 7, 'Queijo muçarela', 600, 'g', 'Padaria e café da manhã', false, 'fatiado'),
      (v_id, 8, 'Leite', 1000, 'mL', 'Padaria e café da manhã', false, 'molho branco'),
      (v_id, 9, 'Manteiga', 40, 'g', 'Padaria e café da manhã', false, 'molho branco'),
      (v_id, 10, 'Farinha de trigo', 40, 'g', 'Mercearia', false, 'molho branco'),
      (v_id, 11, 'Noz-moscada', null, 'pacote', 'Mercearia', false, null),
      (v_id, 12, 'Queijo parmesão', 50, 'g', 'Mercearia', false, 'ralado'),
      (v_id, 13, 'Sal', null, 'kg', 'Mercearia', false, null),
      (v_id, 14, 'Pimenta-do-reino', null, 'pacote', 'Mercearia', false, null);
  end if;
  if not exists (select 1 from public.recipes where name = 'Brigadeiro de panela') then
    insert into public.recipes (name, category, servings, prep_minutes, steps, notes, created_by)
    values ('Brigadeiro de panela', 'Sobremesa', 8, 20, '1. Numa panela, misture o leite condensado, o chocolate em pó e a manteiga.
2. Cozinhe em fogo baixo, mexendo sem parar, até desgrudar do fundo da panela (uns 10 minutos).
3. Desligue, misture o creme de leite e sirva morno ou frio, de colher, com granulado por cima.', 'Para enrolar docinhos, não use o creme de leite e cozinhe um pouco mais.', v_mestre)
    returning id into v_id;
    insert into public.recipe_ingredients (recipe_id, position, name, quantity, unit, category, is_alcoholic, note) values
      (v_id, 0, 'Leite condensado', 2, 'caixa', 'Mercearia', false, '395 g cada'),
      (v_id, 1, 'Chocolate em pó', 60, 'g', 'Mercearia', false, '50% cacau'),
      (v_id, 2, 'Manteiga', 15, 'g', 'Padaria e café da manhã', false, '1 colher de sopa'),
      (v_id, 3, 'Creme de leite', 1, 'caixa', 'Mercearia', false, 'caixinha de 200 g'),
      (v_id, 4, 'Granulado', null, 'pacote', 'Mercearia', false, 'opcional');
  end if;
  if not exists (select 1 from public.recipes where name = 'Arroz de forno') then
    insert into public.recipes (name, category, servings, prep_minutes, steps, notes, created_by)
    values ('Arroz de forno', 'Prato principal', 10, 60, '1. Cozinhe o arroz como de costume. Cozinhe o frango em água com sal e desfie.
2. Refogue a cebola e o alho no óleo, junte o frango, a cenoura ralada, o milho, a ervilha e o presunto picado. Acerte o sal.
3. Desligue e misture o arroz, o requeijão, o creme de leite e o cheiro-verde.
4. Passe para uma assadeira, cubra com a muçarela e o parmesão e asse a 200 °C por 20 minutos, até gratinar.', 'Bom para aproveitar arroz que sobrou: 500 g de arroz cru dão cerca de 1,5 kg cozido.', v_mestre)
    returning id into v_id;
    insert into public.recipe_ingredients (recipe_id, position, name, quantity, unit, category, is_alcoholic, note) values
      (v_id, 0, 'Arroz', 500, 'g', 'Mercearia', false, null),
      (v_id, 1, 'Peito de frango', 500, 'g', 'Carnes', false, null),
      (v_id, 2, 'Presunto', 200, 'g', 'Padaria e café da manhã', false, 'picado'),
      (v_id, 3, 'Cenoura', 1, 'un', 'Hortifrúti', false, 'ralada'),
      (v_id, 4, 'Milho verde', 1, 'lata', 'Mercearia', false, 'escorrido'),
      (v_id, 5, 'Ervilha', 1, 'lata', 'Mercearia', false, 'escorrida'),
      (v_id, 6, 'Cebola', 1, 'un', 'Hortifrúti', false, 'picada'),
      (v_id, 7, 'Alho', 10, 'g', 'Hortifrúti', false, '2 dentes'),
      (v_id, 8, 'Óleo', 30, 'mL', 'Mercearia', false, null),
      (v_id, 9, 'Requeijão', 1, 'pote', 'Padaria e café da manhã', false, '200 g'),
      (v_id, 10, 'Creme de leite', 1, 'caixa', 'Mercearia', false, 'caixinha de 200 g'),
      (v_id, 11, 'Cheiro-verde', 0.5, 'maço', 'Hortifrúti', false, null),
      (v_id, 12, 'Queijo muçarela', 300, 'g', 'Padaria e café da manhã', false, 'fatiado ou ralado'),
      (v_id, 13, 'Queijo parmesão', 50, 'g', 'Mercearia', false, 'ralado'),
      (v_id, 14, 'Sal', null, 'kg', 'Mercearia', false, null);
  end if;
  if not exists (select 1 from public.recipes where name = 'Macarrão alho e óleo') then
    insert into public.recipes (name, category, servings, prep_minutes, steps, notes, created_by)
    values ('Macarrão alho e óleo', 'Prato principal', 6, 20, '1. Cozinhe o macarrão em bastante água fervente com sal até ficar al dente. Guarde 1 xícara da água do cozimento e escorra.
2. Numa frigideira grande, aqueça o azeite em fogo baixo e doure o alho fatiado sem deixar queimar.
3. Junte o macarrão, a salsinha e um pouco da água do cozimento e misture bem. Acerte o sal e sirva com parmesão.', 'A pimenta calabresa é opcional, para quem gosta de ardido.', v_mestre)
    returning id into v_id;
    insert into public.recipe_ingredients (recipe_id, position, name, quantity, unit, category, is_alcoholic, note) values
      (v_id, 0, 'Macarrão espaguete', 500, 'g', 'Mercearia', false, null),
      (v_id, 1, 'Alho', 30, 'g', 'Hortifrúti', false, '6 dentes, fatiados'),
      (v_id, 2, 'Azeite', 100, 'mL', 'Mercearia', false, null),
      (v_id, 3, 'Salsinha', 0.5, 'maço', 'Hortifrúti', false, 'picada'),
      (v_id, 4, 'Pimenta calabresa', null, 'pacote', 'Mercearia', false, 'opcional'),
      (v_id, 5, 'Queijo parmesão', null, 'g', 'Mercearia', false, 'ralado, para servir'),
      (v_id, 6, 'Sal', null, 'kg', 'Mercearia', false, null);
  end if;
  if not exists (select 1 from public.recipes where name = 'Molho branco') then
    insert into public.recipes (name, category, servings, prep_minutes, steps, notes, created_by)
    values ('Molho branco', 'Molho', 4, 20, '1. Numa panela, derreta a manteiga e doure a cebola ralada.
2. Junte a farinha e mexa por 1 minuto.
3. Acrescente o leite aos poucos, mexendo sem parar, até engrossar.
4. Tempere com sal e noz-moscada. Desligue e misture o creme de leite.', 'Serve para massas, lasanha e gratinados. A massa não está nesta receita.', v_mestre)
    returning id into v_id;
    insert into public.recipe_ingredients (recipe_id, position, name, quantity, unit, category, is_alcoholic, note) values
      (v_id, 0, 'Leite', 500, 'mL', 'Padaria e café da manhã', false, null),
      (v_id, 1, 'Manteiga', 30, 'g', 'Padaria e café da manhã', false, null),
      (v_id, 2, 'Farinha de trigo', 30, 'g', 'Mercearia', false, '2 colheres de sopa'),
      (v_id, 3, 'Cebola', 0.5, 'un', 'Hortifrúti', false, 'ralada'),
      (v_id, 4, 'Creme de leite', 1, 'caixa', 'Mercearia', false, 'caixinha de 200 g'),
      (v_id, 5, 'Noz-moscada', null, 'pacote', 'Mercearia', false, null),
      (v_id, 6, 'Sal', null, 'kg', 'Mercearia', false, null);
  end if;
  if not exists (select 1 from public.recipes where name = 'Molho bolonhesa') then
    insert into public.recipes (name, category, servings, prep_minutes, steps, notes, created_by)
    values ('Molho bolonhesa', 'Molho', 6, 50, '1. Numa panela, aqueça o azeite e refogue a cebola, a cenoura ralada e o alho.
2. Junte a carne moída e frite, soltando com a colher, até perder a cor.
3. Acrescente o tomate pelado amassado, sal e pimenta-do-reino. Cozinhe tampado em fogo baixo por 30 minutos, mexendo de vez em quando.', 'A massa não está nesta receita. Fica ainda melhor de um dia para o outro.', v_mestre)
    returning id into v_id;
    insert into public.recipe_ingredients (recipe_id, position, name, quantity, unit, category, is_alcoholic, note) values
      (v_id, 0, 'Carne moída', 500, 'g', 'Carnes', false, 'patinho ou acém'),
      (v_id, 1, 'Tomate italiano pelado', 2, 'lata', 'Mercearia', false, 'lata de 400 g'),
      (v_id, 2, 'Cebola', 1, 'un', 'Hortifrúti', false, 'picada'),
      (v_id, 3, 'Cenoura', 1, 'un', 'Hortifrúti', false, 'ralada'),
      (v_id, 4, 'Alho', 10, 'g', 'Hortifrúti', false, '2 dentes'),
      (v_id, 5, 'Azeite', 30, 'mL', 'Mercearia', false, null),
      (v_id, 6, 'Sal', null, 'kg', 'Mercearia', false, null),
      (v_id, 7, 'Pimenta-do-reino', null, 'pacote', 'Mercearia', false, null);
  end if;
end;
$$;
