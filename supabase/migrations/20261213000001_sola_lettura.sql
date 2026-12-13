-- Terzo tipo di utente: "sola lettura".
-- Vede tutto (note, foto, vocali, commenti, liste, archivio) ma non crea, non modifica,
-- non commenta, non aggiunge né elimina nulla. Un admin non può essere in sola lettura.
-- Le regole sono nel database (policy RLS): l'app nasconde solo i pulsanti.

alter table public.operatori
  add column sola_lettura boolean not null default false,
  add constraint operatori_admin_non_sola_lettura check (not (is_admin and sola_lettura));

-- true se l'utente collegato è un operatore attivo che può scrivere (operatore o admin)
create or replace function public.puo_scrivere()
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select coalesce((select not sola_lettura from public.operatori where auth_user_id = auth.uid() and attivo), false);
$$;

-- Stessi controlli di prima + nessuno cambia da solo il proprio "sola lettura"
create or replace function public.operatori_controlli()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    if old.auth_user_id is not null then
      raise exception 'Questo operatore ha già fatto il primo accesso: si elimina con il pulsante Elimina dell''app (solo admin) oppure si disattiva.';
    end if;
    return old;
  end if;

  new.nome := trim(new.nome);
  new.codice := nullif(trim(new.codice), '');
  new.email := nullif(trim(new.email), '');
  new.telefono := nullif(public.normalizza_telefono(new.telefono), '');

  if auth.uid() is null then
    return new;  -- contesto fidato
  end if;

  if tg_op = 'INSERT' then
    new.auth_user_id := null;  -- il collegamento lo crea solo la Edge Function del primo accesso
    new.created_at := now();
    return new;
  end if;

  -- UPDATE dall'app
  new.id := old.id;
  new.auth_user_id := old.auth_user_id;
  new.created_at := old.created_at;

  if old.auth_user_id = auth.uid()
     and (new.is_admin <> old.is_admin or new.attivo <> old.attivo or new.sola_lettura <> old.sola_lettura) then
    raise exception 'Non puoi cambiare il tuo ruolo né disattivarti da solo.';
  end if;

  -- il telefono è il nome utente: cambiarlo dopo il primo accesso romperebbe il login
  if old.auth_user_id is not null and new.telefono is distinct from old.telefono then
    raise exception 'Per cambiare il telefono di un operatore che ha già fatto il primo accesso, usa prima "Reimposta accesso".';
  end if;

  return new;
end;
$$;

-- Note: lettura a tutti; creare, modificare ed eliminare solo chi può scrivere
drop policy "inserimento note" on public.note;
create policy "inserimento note" on public.note
  for insert to authenticated with check (public.puo_scrivere());
drop policy "modifica note" on public.note;
create policy "modifica note" on public.note
  for update to authenticated using (public.puo_scrivere()) with check (public.puo_scrivere());
drop policy "eliminazione note" on public.note;
create policy "eliminazione note" on public.note
  for delete to authenticated using (public.is_admin() or (public.puo_scrivere() and public.is_autore(id)));

-- Allegati
drop policy "inserimento allegati" on public.note_allegati;
create policy "inserimento allegati" on public.note_allegati
  for insert to authenticated with check (public.puo_scrivere());
drop policy "eliminazione allegati" on public.note_allegati;
create policy "eliminazione allegati" on public.note_allegati
  for delete to authenticated using (public.is_admin() or (public.puo_scrivere() and public.is_autore(nota_id)));

-- Commenti
drop policy "inserimento commenti" on public.commenti;
create policy "inserimento commenti" on public.commenti
  for insert to authenticated with check (public.puo_scrivere());

-- File di foto e vocali nello Storage
drop policy "allegati caricamento" on storage.objects;
create policy "allegati caricamento" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'note-allegati' and public.puo_scrivere());
drop policy "allegati eliminazione" on storage.objects;
create policy "allegati eliminazione" on storage.objects
  for delete to authenticated
  using (bucket_id = 'note-allegati' and (public.is_admin() or (public.puo_scrivere() and public.is_autore_percorso(name))));
