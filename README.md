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
ore da fare     = ore dovute - ferie, permesso o malattia     (festivi: 0)
uscita prevista = ingresso + ore da fare + pausa
lavorato        = uscita - ingresso - pausa                   (mai sotto zero)
saldo giornata  = lavorato - ore da fare                      (recupero: 0 - ore dovute)
saldo totale    = saldo iniziale + somma delle giornate completate
```

- I secondi si ignorano: 08:15:45 vale 08:15.
- Una giornata in corso o incompleta non entra in nessun saldo.
- Un turno oltre la mezzanotte appartiene al giorno di ingresso. L'ora è sempre quella di Roma.
- Dopo 16 ore senza uscita la giornata è considerata incompleta.
- Ogni giornata conserva la propria pausa e le proprie ore dovute: cambiare l'orario settimanale non
  tocca lo storico. Sabato e domenica partono da 0 ore dovute: se lavori, è tutto straordinario.
- Ferie, permessi, malattia, riposo e altro non cambiano il saldo. Il **recupero ore** scala le ore dovute dalla banca
  ore. Le assenze future contano solo quando arriva il giorno.
- I festivi nazionali sono calcolati sul telefono; il patrono si imposta a mano.
- "Tieni in Home" fissa un'uscita anticipata solo sullo schermo: il saldo dipende dalla timbratura.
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

- `src/i18n`: testi in italiano e inglese; una frase mancante in `en.ts` blocca la compilazione
- `src/domain`: calcoli, funzioni pure senza interfaccia né database
- `src/data`: database, timbrature, backup, esportazioni
- `src/features`: schermate
- `src/components`, `src/hooks`: parti comuni

Ogni push su `main` esegue i controlli e pubblica su GitHub Pages
(*Settings → Pages → Source: GitHub Actions*).

## Licenza

Copyright © 2026 FT Appworks

ClockBank è software libero, distribuito con la [GNU General Public License versione 3](LICENSE). Puoi
usarlo, studiarlo, modificarlo e ridistribuirlo; se ne distribuisci una versione modificata, devi
pubblicarne il codice con la stessa licenza e mantenere questo avviso.

Il programma è fornito senza alcuna garanzia, nei limiti consentiti dalla legge. Le librerie incluse
mantengono le proprie licenze:
[elenco completo](https://ft-appworks.github.io/clockbank/third-party-licenses.txt).
