-- Cardápio e caderno de receitas no Armazém (pedido do Gus em 15/12).
-- Caderno de receitas próprio do grupo (vale para todas as aventuras): nome, categoria, rendimento, tempo,
-- ingredientes em unidades de compra e modo de preparo. O cardápio de cada aventura divide os dias em refeições
-- (café, almoço, lanche, jantar, ceia), cada uma com receitas, número de pessoas e quem cozinha.
-- O site calcula os ingredientes e, quando a pessoa manda, leva a soma para a lista de compras do Armazém
-- (itens marcados com menu_key; o preço que o grupo puser no Armazém continua valendo).
-- Nova permissão "Cardápio e receitas" (área 'cardapio'): por enquanto só o Mestre, fora das permissões padrão.

-- Nova área de permissão.
alter table public.person_permissions drop constraint person_permissions_area_check;
alter table public.person_permissions add constraint person_permissions_area_check check (
  area in (
    'aventura', 'datas', 'estalagens', 'decisao', 'disponibilidade', 'presenca', 'armazem', 'cardapio', 'custos',
    'bau', 'membros', 'chat', 'permissoes'
  )
);

create or replace function public.minhas_permissoes()
returns table (area text, ver boolean, editar boolean, excluir boolean)
language sql stable security definer set search_path = ''
as $$
  select a.area, public.pode(a.area, 'ver'), public.pode(a.area, 'editar'), public.pode(a.area, 'excluir')
  from unnest(array[
    'aventura', 'datas', 'estalagens', 'decisao', 'disponibilidade', 'presenca', 'armazem', 'cardapio', 'custos',
    'bau', 'membros', 'chat', 'permissoes'
  ]) as a(area)
  where public.is_approved();
$$;

-- ---------------------------------------------------------------------------
-- Caderno de receitas
-- ---------------------------------------------------------------------------
create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 120),
  category text not null check (length(trim(category)) between 1 and 40),
  servings integer not null check (servings between 1 and 200),
  prep_minutes integer check (prep_minutes is null or prep_minutes between 1 and 2880),
  steps text check (steps is null or length(steps) <= 8000),
  notes text check (notes is null or length(notes) <= 2000),
  source_url text check (source_url is null or (length(source_url) <= 500 and source_url ~* '^https?://')),
  created_at timestamptz not null default now(),
  created_by uuid references public.people (id) on delete set null,
  updated_at timestamptz not null default now()
);
comment on table public.recipes is 'Caderno de receitas do grupo (todas as aventuras).';
comment on column public.recipes.servings is 'Rendimento: para quantas pessoas as quantidades dos ingredientes servem.';

create table public.recipe_ingredients (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  position integer not null default 0,
  name text not null check (length(trim(name)) between 1 and 120),
  -- null = "a gosto" (entra na lista de compras sem quantidade).
  quantity numeric(10, 3) check (quantity is null or quantity > 0),
  unit text not null check (length(trim(unit)) between 1 and 20),
  category text check (category is null or length(category) <= 40),
  is_alcoholic boolean not null default false,
  note text check (note is null or length(note) <= 120)
);
create index recipe_ingredients_recipe_idx on public.recipe_ingredients (recipe_id, position);

-- ---------------------------------------------------------------------------
-- Cardápio de cada aventura
-- ---------------------------------------------------------------------------
create table public.menu_meals (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  day_number integer not null check (day_number between 1 and 60),
  meal text not null check (meal in ('cafe', 'almoco', 'lanche', 'jantar', 'ceia')),
  people integer not null check (people between 1 and 200),
  cooks text check (cooks is null or length(cooks) <= 200),
  notes text check (notes is null or length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, day_number, meal)
);

create table public.menu_meal_recipes (
  meal_id uuid not null references public.menu_meals (id) on delete cascade,
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  primary key (meal_id, recipe_id)
);
create index menu_meal_recipes_recipe_idx on public.menu_meal_recipes (recipe_id);

create trigger recipes_touch before update on public.recipes
  for each row execute function public.touch_updated_at();
create trigger menu_meals_touch before update on public.menu_meals
  for each row execute function public.touch_updated_at();

-- Itens da lista de compras que vieram do cardápio: chave do ingrediente somado e memória de cálculo.
alter table public.pantry_items
  add column menu_key text check (menu_key is null or length(menu_key) <= 200),
  add column menu_detail text check (menu_detail is null or length(menu_detail) <= 4000);
create unique index pantry_items_menu_key_idx on public.pantry_items (event_id, menu_key) where menu_key is not null;
comment on column public.pantry_items.menu_key is 'Preenchido quando o item veio do Cardápio (ingrediente somado).';

-- ---------------------------------------------------------------------------
-- RLS: tudo depende da permissão "Cardápio e receitas".
-- ---------------------------------------------------------------------------
alter table public.recipes enable row level security;
alter table public.recipe_ingredients enable row level security;
alter table public.menu_meals enable row level security;
alter table public.menu_meal_recipes enable row level security;

revoke all on public.recipes, public.recipe_ingredients, public.menu_meals, public.menu_meal_recipes from anon;
grant select, insert, update, delete on public.recipes, public.recipe_ingredients, public.menu_meals,
  public.menu_meal_recipes to authenticated;

create policy recipes_select on public.recipes for select to authenticated
  using ((select public.pode('cardapio', 'ver')));
create policy recipes_insert on public.recipes for insert to authenticated
  with check ((select public.pode('cardapio', 'editar')) and created_by = (select public.current_person_id()));
create policy recipes_update on public.recipes for update to authenticated
  using ((select public.pode('cardapio', 'editar'))) with check ((select public.pode('cardapio', 'editar')));
create policy recipes_delete on public.recipes for delete to authenticated
  using (
    (select public.pode('cardapio', 'excluir'))
    or ((select public.pode('cardapio', 'editar')) and created_by = (select public.current_person_id()))
  );

create policy recipe_ingredients_select on public.recipe_ingredients for select to authenticated
  using ((select public.pode('cardapio', 'ver')));
create policy recipe_ingredients_insert on public.recipe_ingredients for insert to authenticated
  with check ((select public.pode('cardapio', 'editar')));
create policy recipe_ingredients_update on public.recipe_ingredients for update to authenticated
  using ((select public.pode('cardapio', 'editar'))) with check ((select public.pode('cardapio', 'editar')));
create policy recipe_ingredients_delete on public.recipe_ingredients for delete to authenticated
  using ((select public.pode('cardapio', 'editar')));

create policy menu_meals_select on public.menu_meals for select to authenticated
  using ((select public.pode('cardapio', 'ver')));
create policy menu_meals_insert on public.menu_meals for insert to authenticated
  with check ((select public.pode('cardapio', 'editar')));
create policy menu_meals_update on public.menu_meals for update to authenticated
  using ((select public.pode('cardapio', 'editar'))) with check ((select public.pode('cardapio', 'editar')));
create policy menu_meals_delete on public.menu_meals for delete to authenticated
  using ((select public.pode('cardapio', 'editar')));

create policy menu_meal_recipes_select on public.menu_meal_recipes for select to authenticated
  using ((select public.pode('cardapio', 'ver')));
create policy menu_meal_recipes_insert on public.menu_meal_recipes for insert to authenticated
  with check ((select public.pode('cardapio', 'editar')));
create policy menu_meal_recipes_delete on public.menu_meal_recipes for delete to authenticated
  using ((select public.pode('cardapio', 'editar')));

-- Quem cuida do cardápio também tira da lista de compras um ingrediente que saiu do cardápio.
drop policy pantry_items_delete on public.pantry_items;
create policy pantry_items_delete on public.pantry_items for delete to authenticated
  using (
    (select public.is_approved())
    and (
      created_by = (select public.current_person_id())
      or (select public.pode('armazem', 'excluir'))
      or (menu_key is not null and (select public.pode('cardapio', 'editar')))
    )
  );
