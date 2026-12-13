import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { dataBreve, dataOra } from '../format'
import { puoModificare, puoScrivere } from '../permessi'
import { nomeOperatore } from '../ricerca'
import {
  aggiornaNota,
  aggiungiCommento,
  caricaAllegato,
  caricaCommenti,
  caricaNota,
  eliminaAllegato,
  eliminaNota,
  percorsoMiniatura,
  type FileDaCaricare,
} from '../supabase'
import type { Commento, Liste, Nota, Operatore } from '../types'
import Allegati from './Allegati'
import CampoCodice from './CampoCodice'
import Conferma from './Conferma'
import Icona from './Icone'
import { SceltaOperatore } from './Scelte'
import { useLink } from './useLink'

interface Props {
  notaId: string
  io: Operatore
  liste: Liste
  onChiudi: () => void
  onCambiata: () => void // la nota è cambiata: aggiornare gli elenchi
  onMessaggio: (testo: string) => void
}

// Dettaglio nota (SPEC 5.6)
export default function DettaglioNota({ notaId, io, liste, onChiudi, onCambiata, onMessaggio }: Props) {
  const [nota, setNota] = useState<Nota | null | undefined>(undefined)
  const [commenti, setCommenti] = useState<Commento[]>([])
  const [errore, setErrore] = useState<string | null>(null)
  const [modifica, setModifica] = useState(false)
  const [conferma, setConferma] = useState<{ testo: string; azione: () => Promise<void> } | null>(null)
  const [attesa, setAttesa] = useState<string | null>(null)

  const ricarica = useCallback(async () => {
    try {
      const [n, c] = await Promise.all([caricaNota(notaId), caricaCommenti(notaId)])
      setNota(n)
      setCommenti(c)
    } catch {
      setErrore('Impossibile caricare la nota. Controlla la connessione.')
    }
  }, [notaId])

  useEffect(() => {
    ricarica()
  }, [ricarica])

  const link = useLink(nota?.allegati ?? [])

  if (nota === undefined || nota === null) {
    return (
      <div className="foglio">
        <div className="foglio-testata con-indietro">
          <PulsanteIndietro onClick={onChiudi} />
          <h2>Nota</h2>
        </div>
        <div className="foglio-corpo">
          <p className={errore ? 'errore riquadro' : 'vuoto'}>
            {errore ?? (nota === null ? 'Nota non trovata (forse è stata eliminata).' : 'Caricamento…')}
          </p>
        </div>
      </div>
    )
  }

  const n = nota
  const modificabile = puoModificare(n, io)
  const scrittura = puoScrivere(io) // false = utente in sola lettura
  const azioniScelte = liste.azioni.filter((a) => a.attiva || a.id === n.azione_id)
  const destinatario = nomeOperatore(liste, n.destinatario_id)

  async function esegui(fn: () => Promise<void>, messaggio?: string) {
    setErrore(null)
    try {
      await fn()
      await ricarica()
      onCambiata()
      if (messaggio) onMessaggio(messaggio)
    } catch (err) {
      setErrore((err as Error).message)
    }
  }

  async function aggiungiAllegati(file: FileDaCaricare[]) {
    for (const [i, f] of file.entries()) {
      setAttesa(`Caricamento ${f.tipo === 'foto' ? 'foto' : 'vocale'} ${i + 1} di ${file.length}…`)
      try {
        await caricaAllegato(n.id, f)
      } catch (err) {
        setErrore((err as Error).message)
      }
    }
    setAttesa(null)
    await ricarica()
    onCambiata()
  }

  function chiediRimozione(chiave: string) {
    const a = n.allegati.find((x) => x.id === chiave)
    if (!a) return
    setConferma({
      testo: `Eliminare ${a.tipo === 'foto' ? 'questa foto' : 'questo vocale'}? L'operazione non si può annullare.`,
      azione: () => esegui(() => eliminaAllegato(a), a.tipo === 'foto' ? 'Foto eliminata' : 'Vocale eliminato'),
    })
  }

  function chiediEliminazione() {
    setConferma({
      testo: `Eliminare la nota ${n.codice} con foto, vocali e commenti? L'operazione non si può annullare.`,
      azione: async () => {
        try {
          await eliminaNota(n)
          onCambiata()
          onMessaggio('Nota eliminata')
          onChiudi()
        } catch (err) {
          setErrore((err as Error).message)
        }
      },
    })
  }

  return (
    <div className="foglio">
      <div className="foglio-testata con-indietro">
        <PulsanteIndietro onClick={onChiudi} />
        <h2>{n.codice}</h2>
      </div>
      <div className="foglio-corpo dettaglio-nota">
        <div className="scheda intestazione-nota">
          <div className="riga-intestazione">
            <span>{dataBreve(n.data)}</span>
            <span className="stati-nota">
              {n.presa_in_carico && !n.chiusa && <span className="stato stato-in-carico">In carico</span>}
              <span className={`stato ${n.chiusa ? 'stato-chiusa' : 'stato-aperta'}`}>{n.chiusa ? 'Chiusa' : 'Aperta'}</span>
            </span>
          </div>
          <p className="persone-nota">
            <Icona nome="persona" dimensione={18} /> {nomeOperatore(liste, n.autore_id)}
            {destinatario && <> → {destinatario}</>}
          </p>
          {n.presa_in_carico && n.presa_in_carico_at && (
            <p className="nota-campo">
              Presa in carico il {dataOra(n.presa_in_carico_at)}
              {n.presa_in_carico_da && ` da ${nomeOperatore(liste, n.presa_in_carico_da)}`}
            </p>
          )}
          {n.chiusa && n.chiusa_at && (
            <p className="nota-campo">
              Chiusa il {dataOra(n.chiusa_at)}
              {n.chiusa_da && ` da ${nomeOperatore(liste, n.chiusa_da)}`}
            </p>
          )}
        </div>

        <dl className="scheda dettaglio">
          <div>
            <dt>Rif Commessa</dt>
            <dd>{n.rif_commessa ? <strong>{n.rif_commessa}</strong> : '—'}</dd>
          </div>
          <div>
            <dt>Rif Bancale</dt>
            <dd>{n.rif_bancale ?? '—'}</dd>
          </div>
        </dl>
        {n.testo && <p className="scheda testo-nota">{n.testo}</p>}

        {modificabile && (
          <div className="pulsanti-fondo">
            <button className="pulsante" onClick={() => setModifica(true)}>
              <Icona nome="matita" dimensione={18} /> Modifica
            </button>
            <button className="pulsante pericolo" onClick={chiediEliminazione}>
              <Icona nome="cestino" dimensione={18} /> Elimina
            </button>
          </div>
        )}

        <div className="modulo blocco">
          <label>
            Azione
            <select
              disabled={!scrittura}
              value={n.azione_id ?? ''}
              onChange={(e) => esegui(() => aggiornaNota(n.id, { azione_id: e.target.value || null }), 'Azione aggiornata')}
            >
              <option value="">Scegli azione</option>
              {azioniScelte.map((a) => (
                <option key={a.id} value={a.id} disabled={!a.attiva}>
                  {a.nome}
                  {a.attiva ? '' : ' (disattivata)'}
                </option>
              ))}
            </select>
          </label>

          <Allegati
            voci={n.allegati.map((a) => ({
              chiave: a.id,
              tipo: a.tipo,
              url: link[a.storage_path],
              miniatura: a.tipo === 'foto' ? link[percorsoMiniatura(a.storage_path)] : undefined,
            }))}
            onAggiungi={scrittura ? aggiungiAllegati : undefined}
            onRimuovi={modificabile ? chiediRimozione : undefined}
            attesa={attesa}
          />
        </div>

        {errore && <p className="errore riquadro">{errore}</p>}

        <Commenti
          nota={n}
          commenti={commenti}
          io={io}
          liste={liste}
          scrittura={scrittura}
          onInviato={() => esegui(async () => {}, 'Commento inviato')}
        />

        {scrittura && <StatoNota
          key={`${n.chiusa}-${n.presa_in_carico}-${n.destinatario_id}`}
          nota={n}
          destinatario={destinatario}
          sonoDestinatario={Boolean(n.destinatario_id) && n.destinatario_id === io.id}
          onSalva={(campi, messaggio) => esegui(() => aggiornaNota(n.id, campi), messaggio)}
        />}
        {!scrittura ? (
          <p className="avviso">Sei in sola lettura: puoi vedere la nota ma non modificarla né commentarla.</p>
        ) : !modificabile && (
          <p className="nota-campo centrata">
            Solo l'autore della nota o un admin può modificarne riferimenti e testo, eliminarla o eliminare foto e vocali.
          </p>
        )}
      </div>

      {modifica && (
        <ModificaNota
          nota={n}
          liste={liste}
          onChiudi={() => setModifica(false)}
          onSalva={async (campi) => {
            await aggiornaNota(n.id, campi)
            setModifica(false)
            await ricarica()
            onCambiata()
            onMessaggio('Nota aggiornata')
          }}
        />
      )}

      {conferma && (
        <Conferma
          testo={conferma.testo}
          etichettaConferma="Elimina"
          attesa={attesa === 'eliminazione'}
          onAnnulla={() => setConferma(null)}
          onConferma={async () => {
            setAttesa('eliminazione')
            await conferma.azione()
            setAttesa(null)
            setConferma(null)
          }}
        />
      )}
    </div>
  )
}

// ---------- Commenti ----------

function Commenti({
  nota,
  commenti,
  io,
  liste,
  scrittura,
  onInviato,
}: {
  nota: Nota
  commenti: Commento[]
  io: Operatore
  liste: Liste
  scrittura: boolean
  onInviato: () => void
}) {
  const [testo, setTesto] = useState('')
  const [errore, setErrore] = useState<string | null>(null)
  const [invio, setInvio] = useState(false)

  async function invia(e: FormEvent) {
    e.preventDefault()
    setErrore(null)
    if (!testo.trim()) return setErrore('Scrivi il commento.')
    setInvio(true)
    try {
      // l'operatore è sempre chi ha fatto l'accesso (lo impone anche il database)
      await aggiungiCommento(nota.id, io.id, testo.trim())
      setTesto('')
      onInviato()
    } catch (err) {
      setErrore((err as Error).message)
    } finally {
      setInvio(false)
    }
  }

  return (
    <section className="commenti">
      <h3>Commenti {commenti.length > 0 && <span className="contatore">{commenti.length}</span>}</h3>
      {commenti.length === 0 && <p className="nota-campo">Nessun commento.</p>}
      <ul>
        {commenti.map((c) => (
          <li key={c.id} className="scheda commento">
            <div className="commento-alto">
              <strong>{nomeOperatore(liste, c.operatore_id)}</strong>
              <span>{dataOra(c.created_at)}</span>
            </div>
            <p>{c.testo}</p>
          </li>
        ))}
      </ul>
      {scrittura && <form className="modulo scheda nuovo-commento" onSubmit={invia}>
        <p className="commento-autore">
          <Icona nome="persona" dimensione={16} /> Commento di <strong>{io.nome}</strong>
        </p>
        <textarea rows={2} value={testo} onChange={(e) => setTesto(e.target.value)} placeholder="Scrivi un commento…" />
        {errore && <p className="errore">{errore}</p>}
        <button className="pulsante primario" disabled={invio}>
          {invio ? 'Invio…' : 'Invia'}
        </button>
      </form>}
    </section>
  )
}

// ---------- Modifica (solo autore o admin) ----------

function ModificaNota({
  nota,
  liste,
  onChiudi,
  onSalva,
}: {
  nota: Nota
  liste: Liste
  onChiudi: () => void
  onSalva: (campi: { rif_commessa: string; rif_bancale: string; destinatario_id: string | null; testo: string }) => Promise<void>
}) {
  const [commessa, setCommessa] = useState(nota.rif_commessa ?? '')
  const [bancale, setBancale] = useState(nota.rif_bancale ?? '')
  const [destinatario, setDestinatario] = useState(nota.destinatario_id ?? '')
  const [testo, setTesto] = useState(nota.testo ?? '')
  const [errore, setErrore] = useState<string | null>(null)
  const [attesa, setAttesa] = useState(false)
  const operatori = liste.operatori.filter((o) => (o.attivo && !o.sola_lettura) || o.id === nota.destinatario_id)

  async function salva(e: FormEvent) {
    e.preventDefault()
    setErrore(null)
    setAttesa(true)
    try {
      await onSalva({ rif_commessa: commessa.trim(), rif_bancale: bancale.trim(), destinatario_id: destinatario || null, testo: testo.trim() })
    } catch (err) {
      setErrore((err as Error).message)
      setAttesa(false)
    }
  }

  return (
    <div className="foglio">
      <div className="foglio-testata">
        <button className="link" onClick={onChiudi}>Annulla</button>
        <h2>Modifica nota</h2>
      </div>
      <form className="foglio-corpo modulo" onSubmit={salva}>
        <CampoCodice etichetta="Rif Commessa" valore={commessa} onCambia={setCommessa} togliInizio={3} togliFine={3} />
        <CampoCodice etichetta="Rif Bancale" valore={bancale} onCambia={setBancale} togliInizio={3} />
        <label>
          Destinatario
          <SceltaOperatore operatori={operatori} valore={destinatario} onCambia={setDestinatario} vuota="Nessun destinatario" vuotaSelezionabile />
        </label>
        <label>
          Nota
          <textarea rows={5} value={testo} onChange={(e) => setTesto(e.target.value)} placeholder="Descrivi il problema…" />
        </label>
        {errore && <p className="errore">{errore}</p>}
        <button className="pulsante primario grande" disabled={attesa}>
          {attesa ? 'Salvataggio…' : 'Salva modifiche'}
        </button>
      </form>
    </div>
  )
}


function PulsanteIndietro({ onClick }: { onClick: () => void }) {
  return (
    <button className="pulsante-indietro" onClick={onClick}>
      <Icona nome="indietro" dimensione={20} /> Indietro
    </button>
  )
}

// Cursori "Presa in carico" e "Nota chiusa" + pulsante Salva: le modifiche valgono solo dopo "Salva".
// "Presa in carico" lo può spostare solo il destinatario (lo controlla anche il database).
function StatoNota({ nota, destinatario, sonoDestinatario, onSalva }: {
  nota: Nota
  destinatario: string
  sonoDestinatario: boolean
  onSalva: (campi: { chiusa?: boolean; presa_in_carico?: boolean }, messaggio: string) => Promise<void>
}) {
  const [chiusa, setChiusa] = useState(nota.chiusa)
  const [inCarico, setInCarico] = useState(nota.presa_in_carico)
  const [salvataggio, setSalvataggio] = useState(false)
  const campi: { chiusa?: boolean; presa_in_carico?: boolean } = {}
  if (chiusa !== nota.chiusa) campi.chiusa = chiusa
  if (inCarico !== nota.presa_in_carico) campi.presa_in_carico = inCarico

  async function salva() {
    const messaggio =
      campi.chiusa !== undefined
        ? chiusa ? 'Nota chiusa' : 'Nota riaperta'
        : inCarico ? 'Nota presa in carico' : 'Presa in carico tolta'
    setSalvataggio(true)
    await onSalva(campi, messaggio)
    setSalvataggio(false)
  }

  return (
    <div className="scheda stato-nota">
      {nota.destinatario_id && (
        <Interruttore
          titolo="Presa in carico"
          spiegazione={
            sonoDestinatario
              ? inCarico ? 'Te ne stai occupando tu' : 'Sposta a destra se te ne occupi tu'
              : `Solo ${destinatario || 'il destinatario'} può prenderla in carico`
          }
          acceso={inCarico}
          onCambia={setInCarico}
          disattivato={salvataggio || !sonoDestinatario}
        />
      )}
      <Interruttore
        titolo="Nota chiusa"
        spiegazione={chiusa ? 'Il problema è risolto' : 'Sposta a destra quando il problema è risolto'}
        acceso={chiusa}
        onCambia={setChiusa}
        disattivato={salvataggio}
      />
      <button className="pulsante primario grande larga" onClick={salva} disabled={!Object.keys(campi).length || salvataggio}>
        {salvataggio ? 'Salvataggio…' : 'Salva'}
      </button>
    </div>
  )
}

function Interruttore({ titolo, spiegazione, acceso, onCambia, disattivato }: {
  titolo: string
  spiegazione: string
  acceso: boolean
  onCambia: (acceso: boolean) => void
  disattivato: boolean
}) {
  return (
    <label className={`interruttore ${disattivato ? 'spento' : ''}`}>
      <span>
        <strong>{titolo}</strong>
        <small>{spiegazione}</small>
      </span>
      <input type="checkbox" role="switch" checked={acceso} onChange={(e) => onCambia(e.target.checked)} disabled={disattivato} />
      <span className="interruttore-binario" aria-hidden="true" />
    </label>
  )
}
