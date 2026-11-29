-- Note: l'operatore (autore_id) è sempre quello che ha fatto l'accesso.
-- Alla creazione il valore mandato dall'app viene ignorato; dopo non si può più cambiare.
-- (Nel contesto fidato - SQL Editor, seed - resta il valore indicato.)
-- Il nome del trigger viene dopo trg_note_before_*: Postgres li esegue in ordine alfabetico,
-- così il controllo "solo autore o admin" di note_before_update resta invariato.

create or replace function public.note_operatore_collegato()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.autore_id := public.current_operatore_id();
    if new.autore_id is null then
      raise exception 'Operatore non collegato a questo accesso.';
    end if;
  else
    new.autore_id := old.autore_id;
  end if;
  return new;
end;
$$;

create trigger trg_note_operatore_collegato
  before insert or update on public.note
  for each row execute function public.note_operatore_collegato();
