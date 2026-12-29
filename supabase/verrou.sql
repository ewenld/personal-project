-- Lancé juste avant schema.sql, dans la même transaction (scripts/relancer-schema.sh).
-- Réserve toutes les tables d'un coup, ou aucune : si l'une est prise (rappels de chaque minute, un joueur qui
-- enregistre sa nuit), on rend tout et on recommence un quart de seconde après. La mise à jour n'attend donc jamais
-- en gardant une table, ce qui créait le « deadlock detected » (Ewen, 29/12).
do $$
declare toutes text;
begin
  select string_agg(format('%I.%I', schemaname, tablename), ', ' order by tablename) into toutes
  from pg_tables where schemaname = 'public' and tableowner = current_user;
  if toutes is null then return; end if;
  for essai in 1..240 loop
    begin
      execute 'lock table ' || toutes || ' in access exclusive mode nowait';
      return;
    exception when lock_not_available then
      perform pg_sleep(0.25);
    end;
  end loop;
  raise warning 'Base occupée depuis une minute : mise à jour sans réserver les tables.';
end $$;
