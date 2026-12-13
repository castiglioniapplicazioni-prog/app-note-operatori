import type { Nota, Operatore } from './types'

// Stesse regole del database (trigger note_before_update e policy RLS):
// autore = account che ha creato la nota oppure operatore indicato come autore
export function isAutore(nota: Nota, io: Operatore): boolean {
  return nota.created_by === io.auth_user_id || nota.autore_id === io.id
}

// Utente in sola lettura: vede tutto ma non crea, non modifica, non commenta
export function puoScrivere(io: Operatore): boolean {
  return !io.sola_lettura
}

// Modificare commessa, bancale, destinatario, testo; eliminare nota, foto, vocali
export function puoModificare(nota: Nota, io: Operatore): boolean {
  return puoScrivere(io) && (io.is_admin || isAutore(nota, io))
}

// Nome del ruolo da mostrare
export function nomeRuolo(o: Operatore): string {
  return o.is_admin ? 'Amministratore' : o.sola_lettura ? 'Sola lettura' : 'Operatore'
}
