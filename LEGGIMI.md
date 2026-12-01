# Massa – la tua app per la palestra

App per iPhone (PWA) che crea un programma di ipertrofia, registra gli allenamenti, suggerisce i carichi, calcola calorie e proteine e mostra i progressi. Funziona offline e i dati restano sul telefono.

Indirizzo dell'app: **https://peciolaangelo-star.github.io/massa/**

---

## 1. Installarla sull'iPhone (una volta sola)

1. Apri **Safari** (deve essere Safari, non Chrome) e vai all'indirizzo dell'app.
2. Tocca il pulsante **Condividi** (il quadrato con la freccia in su).
3. Scorri e tocca **Aggiungi alla schermata Home**, poi **Aggiungi**.
4. Apri l'app dall'icona verde **Massa** sulla schermata Home e compila la configurazione.

Da quel momento funziona anche senza internet (per esempio in palestra senza campo).

## 2. Fare il backup (consigliato ogni 1–2 settimane)

I dati stanno solo sul telefono. Se cancelli l'app o i dati di Safari, si perdono.

- Nell'app: **Altro → Esporta backup** → **Salva in File** → scegli **iCloud Drive**.
- Per ripristinare: **Altro → Ripristina da backup** e scegli il file.
- **Esporta per Excel** crea un file .csv con tutti gli allenamenti e le pesate.

### Backup nel cloud (facoltativo, gratis)

In **Altro → Backup nel cloud** crei un account con email e password. Ti arriva un'email di conferma: apri il link (se poi si apre una pagina che non carica, è normale), torna nell'app e tocca **Accedi**. Da quel momento, dopo ogni allenamento o pesata, l'app salva una copia online. Su un telefono nuovo: installi l'app, accedi e scegli di ripristinare.

I dati stanno su Supabase (progetto "massa", piano gratuito). Ogni account vede solo i propri dati. Nota: i progetti gratuiti Supabase vengono messi in pausa dopo circa una settimana senza uso; si riattivano dal sito supabase.com con un clic, e l'app continua comunque a funzionare offline.

## 3. Ricevere gli aggiornamenti sul telefono

Non devi reinstallare niente. Quando c'è una versione nuova:

1. Apri l'app con internet attivo.
2. In alto compare **"È disponibile una nuova versione" → Aggiorna**. Toccalo.
   (Oppure: **Altro → Controlla aggiornamenti**.)

I tuoi dati non vengono toccati dagli aggiornamenti.

## 4. Pubblicare una modifica (dal PC)

Dopo aver cambiato i file nella cartella `palestra-app` (da solo o chiedendo a Claude):

1. Apri PowerShell nella cartella `C:\Users\angel\OneDrive\palestra-app`.
2. Lancia:

   ```powershell
   powershell -ExecutionPolicy Bypass -File pubblica.ps1 "cosa ho cambiato"
   ```

3. Lo script aumenta il numero di versione e invia tutto a GitHub. Dopo 1–2 minuti la nuova versione è online e sul telefono compare **Aggiorna**.

Per provare l'app sul PC prima di pubblicarla:

```powershell
powershell -ExecutionPolicy Bypass -File serve.ps1
```

e apri http://localhost:8123 in Edge. I test automatici della logica sono su http://localhost:8123/tests/ (devono essere tutti verdi prima di pubblicare).

Le schermate dell'app sono anche in Figma: https://www.figma.com/design/ab9E3p7l2Pxeham7vvdnxL

## Costi

Zero. GitHub Pages è gratuito; la PWA non passa dall'App Store. Se un giorno vorrai pubblicarla sugli store, il codice è già diviso in moduli (`js/`) e i dati passano tutti da `js/storage.js`, quindi si può impacchettare (per esempio con Capacitor) senza riscriverla.

## Avvertenze

Le indicazioni su allenamento e alimentazione sono generali, per adulti in salute, e non sostituiscono medico, dietista o allenatore.
