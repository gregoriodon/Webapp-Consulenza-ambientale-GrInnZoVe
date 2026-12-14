# GrInnZoVe – Consulenza sostenibilità ambientale (v25)

Webapp statica per la raccolta dei dati aziendali. Non richiede installazione, server applicativo, database remoto o compilazione.

## Pubblicazione su GitHub Pages

1. Creare un repository pubblico (esempio: `grinnzove-consulenza`) oppure usare il repository già esistente dedicato all'app.
2. Estrarre lo ZIP e caricare **i file contenuti al suo interno direttamente nella radice del repository**, inclusi `.nojekyll` e tutti i loghi. Non caricare lo ZIP come unico file.
3. Effettuare il commit sul branch `main`.
4. Aprire Settings → Pages → Build and deployment → Source: Deploy from a branch. Selezionare `main`, `/(root)` e Save.
5. Quando il deployment è completato, aprire l'indirizzo indicato in Pages, normalmente `https://NOMEUTENTE.github.io/grinnzove-consulenza/`.
6. Consentire i download multipli se richiesto dal browser. Per uso offline, aprire almeno una volta il sito online e attendere che i file siano memorizzati dal service worker.

## Dati e riservatezza

- L'app è pubblica ma i dati inseriti sono conservati localmente nel browser (`localStorage`), non nel repository. Non c'è sincronizzazione fra dispositivi o utenti, né autenticazione.
- Prima del passaggio da un file HTML locale o altro indirizzo al sito, usare **Scarica Backup** nella vecchia app e **Importa backup** nel nuovo sito. Conservare il backup in un luogo protetto.
- I dati del browser possono essere persi cancellando i dati del sito, usando la navigazione privata o superando lo spazio disponibile. Fare backup regolari. Le foto dei cartellini sono incluse nel backup quando salvate nella razione.
- Non caricare su GitHub backup, Excel aziendali, foto dei cartellini o informazioni personali/aziendali. Verificare anche l'autorizzazione alla pubblicazione dei loghi.
- Su GitHub Pages repository differenti dello stesso account condividono l'origine del browser: evitare copie parallele della stessa app sullo stesso dominio se devono usare archivi separati.

## Aggiornamenti

Sostituire i file nella stessa radice del repository. Mantenere lo stesso indirizzo per conservare i dati locali. Fare prima un backup; aggiornare anche `sw.js` (versione della cache) a ogni nuova release. Se necessario ricaricare la pagina. La versione per GitHub Pages conserva la logica della v25; sono stati aggiornati i metadati PWA e aggiunti i file di pubblicazione.
