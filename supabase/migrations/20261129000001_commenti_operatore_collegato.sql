-- Commenti: l'operatore è sempre quello che ha fatto l'accesso.
-- Il valore mandato dall'app viene ignorato, così nessuno può commentare a nome di un altro.
-- (Nel contesto fidato - SQL Editor, seed - resta il valore indicato.)

create or replace function public.commenti_operatore_collegato()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if auth.uid() is not null then
    new.operatore_id := public.current_operatore_id();
    if new.operatore_id is null then
      raise exception 'Operatore non collegato a questo accesso.';
    end if;
  end if;
  return new;
end;
$$;

create trigger commenti_operatore_collegato
  before insert on public.commenti
  for each row execute function public.commenti_operatore_collegato();

-- il commento non si può spostare su un altro operatore
create or replace function public.commenti_operatore_fisso()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is not null then
    new.operatore_id := old.operatore_id;
  end if;
  return new;
end;
$$;

create trigger commenti_operatore_fisso
  before update on public.commenti
  for each row execute function public.commenti_operatore_fisso();
