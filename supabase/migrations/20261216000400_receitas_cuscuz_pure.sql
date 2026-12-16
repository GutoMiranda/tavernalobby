-- Cuscuz (4 versões) e purê de batata, pedidos pelo Gus em 16/12, escritas e padronizadas em unidades de compra
-- (mesmas regras da migração 36). Só insere se ainda não houver receita com o mesmo nome; autor: o Mestre.

do $$
declare
  v_mestre uuid := (select id from public.people where is_admin order by created_at limit 1);
  v_id uuid;
begin
  if not exists (select 1 from public.recipes where name = 'Cuscuz nordestino') then
    insert into public.recipes (name, category, servings, prep_minutes, steps, notes, created_by)
    values ('Cuscuz nordestino', 'Café da manhã', 4, 20, '1. Numa tigela, misture o flocão com o sal e vá molhando com água aos poucos (cerca de 1 xícara), até ficar úmido e soltinho, como farofa molhada. Deixe hidratar por 10 minutos.
2. Coloque água na parte de baixo da cuscuzeira, encha a parte de cima com o flocão sem apertar e tampe.
3. Cozinhe no vapor por cerca de 10 minutos depois que a água ferver, até soltar um cheiro de milho cozido.
4. Desenforme e sirva quente com manteiga.', 'Sem cuscuzeira, dá para fazer numa peneira de metal sobre uma panela com água fervente, tampada. 1 pacote de flocão (500 g) rende umas 4 pessoas.', v_mestre)
    returning id into v_id;
    insert into public.recipe_ingredients (recipe_id, position, name, quantity, unit, category, is_alcoholic, note) values
      (v_id, 0, 'Flocão de milho', 500, 'g', 'Mercearia', false, '1 pacote'),
      (v_id, 1, 'Manteiga', 30, 'g', 'Padaria e café da manhã', false, 'para servir'),
      (v_id, 2, 'Sal', null, 'kg', 'Mercearia', false, null);
  end if;
  if not exists (select 1 from public.recipes where name = 'Cuscuz com ovo e queijo coalho') then
    insert into public.recipes (name, category, servings, prep_minutes, steps, notes, created_by)
    values ('Cuscuz com ovo e queijo coalho', 'Café da manhã', 4, 25, '1. Hidrate o flocão com sal e água como no cuscuz nordestino e cozinhe na cuscuzeira por 10 minutos.
2. Enquanto isso, doure o queijo coalho em cubos numa frigideira com um pouco de manteiga e reserve.
3. Na mesma frigideira, faça os ovos mexidos ou fritos com o resto da manteiga e sal.
4. Sirva o cuscuz quente com manteiga, os ovos e o queijo por cima.', null, v_mestre)
    returning id into v_id;
    insert into public.recipe_ingredients (recipe_id, position, name, quantity, unit, category, is_alcoholic, note) values
      (v_id, 0, 'Flocão de milho', 500, 'g', 'Mercearia', false, '1 pacote'),
      (v_id, 1, 'Ovo', 4, 'un', 'Hortifrúti', false, null),
      (v_id, 2, 'Queijo coalho', 200, 'g', 'Padaria e café da manhã', false, 'em cubos'),
      (v_id, 3, 'Manteiga', 40, 'g', 'Padaria e café da manhã', false, null),
      (v_id, 4, 'Sal', null, 'kg', 'Mercearia', false, null);
  end if;
  if not exists (select 1 from public.recipes where name = 'Cuscuz com carne seca') then
    insert into public.recipes (name, category, servings, prep_minutes, steps, notes, created_by)
    values ('Cuscuz com carne seca', 'Prato principal', 6, 60, '1. Na véspera, deixe a carne seca de molho em água na geladeira, trocando a água 3 ou 4 vezes, para tirar o sal.
2. Cozinhe a carne em água por 30 minutos (ou 15 na panela de pressão), escorra e desfie.
3. Numa frigideira, derreta a manteiga e refogue a cebola e o alho. Junte a carne desfiada, doure bem e finalize com cheiro-verde.
4. Hidrate o flocão com sal e água e cozinhe na cuscuzeira por 10 minutos.
5. Sirva o cuscuz com a carne seca por cima.', 'Precisa começar na véspera para dessalgar a carne. Fica ótimo com manteiga de garrafa no lugar da manteiga comum.', v_mestre)
    returning id into v_id;
    insert into public.recipe_ingredients (recipe_id, position, name, quantity, unit, category, is_alcoholic, note) values
      (v_id, 0, 'Flocão de milho', 500, 'g', 'Mercearia', false, '1 pacote'),
      (v_id, 1, 'Carne seca', 500, 'g', 'Carnes', false, 'dessalgada na véspera'),
      (v_id, 2, 'Cebola', 1, 'un', 'Hortifrúti', false, 'em tiras'),
      (v_id, 3, 'Alho', 10, 'g', 'Hortifrúti', false, '2 dentes'),
      (v_id, 4, 'Manteiga', 50, 'g', 'Padaria e café da manhã', false, null),
      (v_id, 5, 'Cheiro-verde', 0.5, 'maço', 'Hortifrúti', false, null),
      (v_id, 6, 'Sal', null, 'kg', 'Mercearia', false, null);
  end if;
  if not exists (select 1 from public.recipes where name = 'Cuscuz paulista') then
    insert into public.recipes (name, category, servings, prep_minutes, steps, notes, created_by)
    values ('Cuscuz paulista', 'Prato principal', 10, 60, '1. Unte uma forma de buraco no meio com azeite e decore o fundo e as laterais com rodelas de ovo cozido, tomate, sardinha, azeitona e ervilha.
2. Numa panela grande, aqueça o azeite e refogue a cebola e o alho. Junte o tomate pelado amassado e cozinhe por 5 minutos.
3. Acrescente a sardinha desfiada (sem espinha), o palmito, a ervilha, a azeitona e o tomate picado restantes. Junte cerca de 750 mL de água, acerte o sal e deixe ferver.
4. Abaixe o fogo e junte aos poucos a farinha de milho e a de mandioca, mexendo sem parar, até a massa desgrudar do fundo da panela. Desligue e misture o cheiro-verde.
5. Coloque a massa na forma decorada, apertando bem. Espere amornar, leve à geladeira por 1 hora e desenforme.', 'Os ovos são cozidos antes (10 minutos na água fervente). Dá para trocar a sardinha por frango desfiado ou atum.', v_mestre)
    returning id into v_id;
    insert into public.recipe_ingredients (recipe_id, position, name, quantity, unit, category, is_alcoholic, note) values
      (v_id, 0, 'Farinha de milho flocada', 500, 'g', 'Mercearia', false, null),
      (v_id, 1, 'Farinha de mandioca', 100, 'g', 'Mercearia', false, null),
      (v_id, 2, 'Sardinha', 2, 'lata', 'Mercearia', false, 'em óleo ou molho'),
      (v_id, 3, 'Tomate italiano pelado', 1, 'lata', 'Mercearia', false, 'lata de 400 g'),
      (v_id, 4, 'Tomate', 300, 'g', 'Hortifrúti', false, 'para decorar e picar'),
      (v_id, 5, 'Cebola', 1, 'un', 'Hortifrúti', false, 'picada'),
      (v_id, 6, 'Alho', 10, 'g', 'Hortifrúti', false, '2 dentes'),
      (v_id, 7, 'Azeite', 100, 'mL', 'Mercearia', false, null),
      (v_id, 8, 'Ervilha', 1, 'lata', 'Mercearia', false, 'escorrida'),
      (v_id, 9, 'Palmito', 1, 'vidro', 'Mercearia', false, 'em rodelas'),
      (v_id, 10, 'Azeitona verde', 100, 'g', 'Mercearia', false, 'fatiada'),
      (v_id, 11, 'Ovo', 4, 'un', 'Hortifrúti', false, 'cozidos, para decorar'),
      (v_id, 12, 'Cheiro-verde', 1, 'maço', 'Hortifrúti', false, null),
      (v_id, 13, 'Sal', null, 'kg', 'Mercearia', false, null);
  end if;
  if not exists (select 1 from public.recipes where name = 'Purê de batata') then
    insert into public.recipes (name, category, servings, prep_minutes, steps, notes, created_by)
    values ('Purê de batata', 'Acompanhamento', 6, 40, '1. Descasque as batatas, corte em pedaços e cozinhe em água com sal por cerca de 20 minutos, até ficarem bem macias.
2. Escorra bem e amasse ainda quente (espremedor ou garfo).
3. Volte ao fogo baixo, junte a manteiga e o leite quente aos poucos, mexendo até ficar cremoso.
4. Acerte o sal e finalize com noz-moscada.', 'Para ficar mais cremoso, troque parte do leite por 1 caixinha de creme de leite. Batata asterix ou monalisa são as melhores para purê.', v_mestre)
    returning id into v_id;
    insert into public.recipe_ingredients (recipe_id, position, name, quantity, unit, category, is_alcoholic, note) values
      (v_id, 0, 'Batata', 1, 'kg', 'Hortifrúti', false, null),
      (v_id, 1, 'Manteiga', 50, 'g', 'Padaria e café da manhã', false, null),
      (v_id, 2, 'Leite', 200, 'mL', 'Padaria e café da manhã', false, 'quente'),
      (v_id, 3, 'Noz-moscada', null, 'pacote', 'Mercearia', false, null),
      (v_id, 4, 'Sal', null, 'kg', 'Mercearia', false, null);
  end if;
end;
$$;
