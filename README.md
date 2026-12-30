# Autopost: nuovi articoli dei siti → Facebook, Telegram (e X)

Ogni 10 minuti il programma controlla l'RSS dei siti elencati in `sites.json` (ora **TuttoInEdicola** e **ScontrinoFelice**) e
pubblica gli articoli nuovi sulla Pagina Facebook, sul canale Telegram (e su X, se configurato) **di quel sito**.
Gira sui server di GitHub: il PC può restare spento.
Come parte: lo avvia **cron-job.org** (account di Eva, cronjob "Sveglia social autopost") ai minuti 3, 13, 23, 33, 43 e 53 di ogni ora,
con una chiamata `POST` a `https://api.github.com/repos/evastarz/social-autopost/actions/workflows/social-autopost.yml/dispatches` e corpo
`{"ref":"main"}` (risposta giusta: 204). Ogni giro fa un solo controllo e finisce in meno di un minuto. Fino al 30/12/2026 restava invece
acceso di continuo e si rilanciava da solo. Se cambi un segreto, il nuovo valore vale dal giro successivo: per applicarlo subito, *Run workflow* con "nessuna prova".

- Post = solo **titolo + link**; l'anteprima la crea il social dal link.
- Prima di ogni post su Facebook lo script fa **rileggere la pagina** a Facebook (come "Scrapa di nuovo" nel Debugger di
  condivisione), così l'immagine dell'anteprima è quella aggiornata.
- Anche su **Telegram** l'anteprima mostra l'immagine aggiornata: lo script chiede a Telegram di rileggere la pagina
  (indirizzo con parametro unico solo per l'anteprima; nel messaggio il link resta pulito).
- Primo avvio di ogni sito: segna gli articoli già esistenti come "visti" e **non** li pubblica.
- Pubblica solo articoli di meno di 48 ore, al massimo 3 per volta, mai due volte lo stesso **a meno che** tu cambi la data
  dell'articolo portandola a dopo l'ultima pubblicazione (es. la data di oggi): in quel caso lo ripubblica.
- Se un social o un sito dà errore arriva un avviso su Telegram, gli altri siti vanno avanti e al giro dopo riprova. Il run diventa
  rosso su GitHub (con una mail) solo se si guasta il programma o non riesce a salvare il registro. Un social è attivo solo se ha tutte le sue chiavi.

## Spegnere un social per un sito (senza toccare i segreti)

In `sites.json`, aggiungi `"disabled": ["x"]` (o `"facebook"`, `"telegram"`) al sito: quel social non viene usato **e non manda avvisi
di errore**. Per riattivarlo basta togliere la voce. Ora: X è spento per entrambi i siti (il piano X è a consumo e serve credito sull'account X).

## La guardia (riserva se cron-job.org si ferma)

Il workflow `guardia.yml` parte circa ogni ora. Se l'ultimo giro è più vecchio di 25 minuti avvia lui il programma; se cron-job.org non lo
avvia da più di 45 minuti manda **un** avviso su Telegram (`ALERT_TG_CHAT_ID`). In quel caso guardare su cron-job.org: 401 = chiave GitHub
scaduta o cambiata, 403 = la chiave non ha accesso a questa repository. Si prova da *Actions → Guardia del programma → Run workflow* con
"Solo controllo" spuntato.

## Aggiungere un sito

Una riga in `sites.json` (`id`, `name`, `feed`, `prefix`), i segreti con quel prefisso e le righe corrispondenti nella sezione `env` di
`.github/workflows/social-autopost.yml`. Vale anche per riattivare X (`TIE_X_API_KEY` ecc.). Non usare `toJSON(secrets)`: dal 2026 GitHub
trattiene quei giri come sospetti ("Action required") finché qualcuno non li approva a mano.

## Segreti (Settings → Secrets and variables → Actions → New repository secret)

Per ogni sito, con il suo prefisso (`TIE_` = TuttoInEdicola, `SF_` = ScontrinoFelice):

| Social | Segreti |
|---|---|
| Facebook | `TIE_FB_PAGE_ID`, `TIE_FB_PAGE_TOKEN` |
| Telegram | `TIE_TG_BOT_TOKEN`, `TIE_TG_CHAT_ID` |
| X (facoltativo) | `TIE_X_API_KEY`, `TIE_X_API_SECRET`, `TIE_X_ACCESS_TOKEN`, `TIE_X_ACCESS_SECRET` |

…e gli stessi con `SF_` per ScontrinoFelice. Se un sito non ha ancora alcun social, il suo run dà errore (gli altri
funzionano comunque).

## Facebook: consigliato il token dell'"utente di sistema" (non scade)

Nel portfolio business crea un **utente di sistema** con accesso completo alla Pagina e all'app, genera un token con scadenza
**Mai** e le autorizzazioni `pages_manage_posts`, `pages_read_engagement`, `pages_show_list`, e mettilo in `*_FB_PAGE_TOKEN`.
Il programma ricava da solo il token della Pagina a ogni esecuzione. (Funziona anche con un normale token di Pagina.)

## Attivare Facebook (alternativa con token personale, vale per entrambe le Pagine)

1. Su <https://developers.facebook.com> → *Le mie app* → *Crea app* (tipo **Business**). Basta **una sola app** per tutte
   le tue Pagine.
2. Da *Graph API Explorer* scegli l'app e genera un token con i permessi `pages_manage_posts`,
   `pages_read_engagement`, `pages_show_list`, selezionando le tue Pagine.
3. Trasformalo in token a lunga durata (`oauth/access_token?grant_type=fb_exchange_token&client_id=APP_ID&client_secret=APP_SECRET&fb_exchange_token=TOKEN`),
   poi chiama `me/accounts`: per ogni Pagina trovi `id` (= `*_FB_PAGE_ID`) e `access_token` (= `*_FB_PAGE_TOKEN`, non
   scade se ricavato da un token a lunga durata).
4. Se l'app è in modalità *Sviluppo* funziona già per te (sei amministratrice di app e Pagine).

## Attivare Telegram (5 minuti, un bot per sito oppure lo stesso bot su due canali)

1. Su Telegram scrivi a **@BotFather** → `/newbot` → ti dà il token (= `*_TG_BOT_TOKEN`).
2. Aggiungi il bot come **amministratore** del canale con il permesso di pubblicare.
3. **Più canali per lo stesso sito**: in `*_TG_CHAT_ID` scrivi gli id separati da virgola (es. `@canale1,@canale2`); lo stesso bot deve essere amministratore di ognuno.
4. `*_TG_CHAT_ID`: `@nomedelcanale` se pubblico; se privato, scrivi un messaggio nel canale e apri
   `https://api.telegram.org/bot<TOKEN>/getUpdates` (l'id inizia con `-100`).

## Attivare X (facoltativo)

Su <https://developer.x.com> crea un'app con permessi **Read and write**; genera *API Key & Secret* e
*Access Token & Secret* dell'account che deve pubblicare. Piano gratuito: circa 500 post al mese.

## Prove manuali (non registrano nulla)

*Actions* → "Pubblica nuovi articoli sui social" → *Run workflow* → menu **Prova manuale**:

- `facebook-controllo-sf` / `-tie`: verifica che Pagina e token funzionino e rilegge l'anteprima, **senza pubblicare**.
- `facebook-pubblica-sf` / `-tie`: pubblica davvero l'ultimo articolo sulla Pagina (poi cancellalo a mano).
- `telegram-sf` / `-tie`: invia l'ultimo articolo sul canale Telegram (poi cancellalo a mano).

## Avvio e prove

*Actions* → "Pubblica nuovi articoli sui social" → *Run workflow* (spunta "simulazione" per vedere i testi senza
pubblicare). **Le esecuzioni automatiche partono solo dal ramo principale** (serve il merge).

```
node test.mjs                                   # prove senza rete
node autopost.mjs --dry-run                     # mostra cosa pubblicherebbe, per tutti i siti
MAX_AGE_HOURS=999 node autopost.mjs --dry-run --site=sf
```

## WhatsApp

Non esiste un modo ufficiale e gratuito per pubblicare in automatico su un **Canale** WhatsApp (nessuna API per i
Canali); l'API WhatsApp Business è a pagamento e solo per messaggi modello a chi ha dato il consenso.

## Cambiare i testi

`facebookText()`, `telegramText()` e `xText()` in `autopost.mjs`.

## Limiti noti e cose da non fare (revisione del 30/12/2026)

- **Non cambiare l'ordine dei canali in `*_TG_CHAT_ID`.** Il primo canale elencato ha il nome storico "telegram" nel registro; se
  si scambiano, i post recenti verrebbero ripubblicati sul canale sbagliato. Per aggiungere un canale mettilo **in fondo**.
- **Registro danneggiato:** se `state/<sito>.json` risulta illeggibile il programma **non pubblica niente** e ti avvisa (prima lo
  trattava come "primo avvio", con il rischio di saltare articoli). Si ripristina dalla cronologia del file su GitHub (pulsante *History*).
- **Salvataggio su GitHub:** se il programma non riesce a salvare l'elenco dei pubblicati (di solito perché i permessi di scrittura
  sono stati tolti: *Settings → Actions → General → Workflow permissions → Read and write*), ti avvisa su Telegram: senza
  salvataggio, al riavvio gli articoli recenti potrebbero essere ripubblicati.
- **Facebook, risposta persa:** se la connessione cade mentre si pubblica, prima di ritentare il programma guarda gli ultimi post
  della Pagina: se quello con lo stesso link c'è già, non lo ripete. Per Telegram questo controllo non è possibile (un bot non
  può rileggere un canale): una connessione caduta nel momento sbagliato può causare un doppione, da cancellare a mano.
- **Termini di GitHub:** le condizioni d'uso di GitHub Actions escludono l'uso "non collegato alla produzione, ai test, al rilascio
  o alla pubblicazione del progetto software" della repository. Un programma che pubblica sui social è in
  una zona grigia (per questo dal 30/12/2026 non resta più acceso di continuo): GitHub potrebbe limitare o fermare le esecuzioni senza preavviso. **Piano B** (portabile): `node autopost.mjs`
  funziona su qualunque computer/server sempre acceso, con Node 22 e le stesse chiavi come variabili d'ambiente
  (`SECRETS_JSON` con i segreti, oppure `TIE_FB_PAGE_ID=…` ecc.), lanciato ogni 10 minuti da `cron`; il registro è nella cartella
  `state/` (la tieni nella repository o su disco).
- **Meta (Facebook):** il token dell'utente di sistema non scade, ma Meta può chiedere ogni tanto una conferma dell'uso dei dati
  dell'app (*Data Use Checkup*) per la mail dell'account sviluppatore: non ignorarla, altrimenti l'app può essere limitata.
