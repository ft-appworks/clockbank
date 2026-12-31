# ClockBank

**App:** https://ft-appworks.github.io/clockbank/

App personale per timbrare ingresso e uscita dal lavoro e tenere la banca ore.
Funziona senza internet, si installa sulla schermata Home e salva i dati **solo sul telefono**.

## Installazione sul telefono

- **iPhone:** apri l'indirizzo in Safari → Condividi → *Aggiungi alla schermata Home*. Fallo **prima** di
  iniziare a timbrare: Safari e l'app installata possono avere archivi separati.
- **Android:** apri l'indirizzo in Chrome → *Installa l'app* (anche da Impostazioni).

## Come si calcola

```
uscita prevista = ingresso + ore dovute + pausa
lavorato        = uscita - ingresso - pausa        (mai sotto zero)
saldo giornata  = lavorato - ore dovute
saldo totale    = saldo iniziale + somma delle giornate completate
```

- I secondi si ignorano: 08:15:45 vale 08:15.
- Una giornata in corso o incompleta non entra in nessun saldo.
- Un turno oltre la mezzanotte appartiene al giorno di ingresso. L'ora è sempre quella di Roma.
- Dopo 16 ore senza uscita la giornata è considerata incompleta.
- Ogni giornata conserva la propria pausa e le proprie ore dovute: cambiare le impostazioni non tocca
  lo storico. Per sabati e permessi si modificano le "Ore dovute" della singola giornata.
- I saldi non vengono salvati ma ricalcolati, quindi una correzione aggiorna tutto.

## Dati e backup

Se perdi il telefono o rimuovi l'app, recuperi solo l'ultimo backup: *Impostazioni → Crea backup* e salvalo
altrove. Il ripristino può **unire** (per ogni data vince la modifica più recente) o **sostituire**.

## Prova sui telefoni (5 minuti)

Da fare su iPhone e su Android, perché questi punti dipendono dal telefono:

1. Installa l'app e aprila dalla nuova icona.
2. Attiva la modalità aereo, chiudi e riapri l'app: deve funzionare.
3. Timbra l'ingresso, chiudi del tutto l'app, riaprila: il turno è ancora in corso.
4. *Aggiungi al calendario*: l'evento compare all'orario giusto e suona.
5. *Impostazioni → Crea backup*: il file si salva dove vuoi e *Ripristina* lo rilegge.
6. *Esporta per Excel*: colonne e accenti sono corretti.
7. In *Storico → Aggiungi* gli orari sono in formato 24 ore (segue le impostazioni del telefono).
8. Con l'app aperta all'orario di uscita compare l'avviso.

Alla fine elimina le giornate di prova dallo Storico.

## Sviluppo

```
npm install
npm run dev        # avvio locale
npm test           # calcoli e dati
npm run e2e        # percorsi completi nel browser
npm run build      # versione da pubblicare, in dist/
```

- `src/domain`: calcoli, funzioni pure senza interfaccia né database
- `src/data`: database, timbrature, backup, esportazioni
- `src/features`: schermate
- `src/components`, `src/hooks`: parti comuni

Ogni push su `main` esegue i controlli e pubblica su GitHub Pages
(*Settings → Pages → Source: GitHub Actions*).
