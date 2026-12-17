# Victure PC530 — Home Assistant

Integrazione custom per la telecamera **Victure PC530** in Home Assistant, con una **card Lovelace dedicata** (`custom:victure-card`) servita direttamente dall'integrazione (nessuna risorsa da aggiungere a mano).

## Cosa offre

- **Camera** live tramite `advanced-camera-card` (PTZ, zoom digitale, menu).
- **Interruttori**: spia LED, registrazione audio, inseguimento movimento, telecamera accesa/privacy.
- **Selettori**: visione notturna (giorno/notte/auto), immagine (dritta/capovolta), rilevamento movimento e suono (sensibilità).
- **Zona di rilevamento** e **orari di rilevamento** con editor interattivi.
- **Posizioni PTZ** (vai/salva 1–3) con anteprima.
- **Microfono "premi e parla"** e riproduzione di un suono.
- **Grafico di connessione** e **velocità in kbit/s**.
- Stato reale dei controlli letto dalla telecamera.

## Il bridge (obbligatorio)

L'integrazione è solo il "telecomando" dentro Home Assistant: per funzionare ha bisogno di un
**bridge locale** che parla davvero con la telecamera, espone un'API HTTP
(`/health`, `/setting`, `/ptz`, `/ir`, `/speak`, `/zone`, `/schedule`, `/state`) e pubblica
lo stream RTSP della PC530.

Il bridge è basato sul progetto open source **[victure-local](https://github.com/zrre/victure-local)**
di **Zarko Nebrigic** (licenza MIT): è lì che si trovano il codice del bridge e la procedura
iniziale per ottenere le credenziali della propria telecamera. Questo repository **non**
ridistribuisce quel codice né alcuna credenziale.

Hai due modi per avere il bridge.

### Metodo 1 — Docker (manuale)

È il metodo che abbiamo usato noi: il bridge gira come container e **pubblica lo stream sul
go2rtc di Frigate** (o su un go2rtc qualsiasi); l'integrazione poi lo contatta via HTTP.

1. Clona il progetto originale e segui la sua guida per la **configurazione iniziale**
   (crea `private/camera.json` e `private/rpc-suffix.bin` dalla *tua* telecamera e dalla
   *tua* copia di `libnooie.so`):
   ```bash
   git clone https://github.com/zrre/victure-local.git
   cd victure-local
   ```
2. Avvia il bridge con un `compose` simile a questo (adatta IP e destinazione RTSP):
   ```yaml
   name: victure-local
   services:
     bridge:
       build: { context: ./bridge, dockerfile: Dockerfile }
       image: victure-local/bridge:latest
       restart: unless-stopped
       init: true
       network_mode: host
       user: "0:0"
       read_only: true
       tmpfs: [ /tmp ]
       environment:
         VICTURE_CONFIG: /app/private/camera.json
         VICTURE_RPC_SUFFIX_FILE: /app/private/rpc-suffix.bin
         VICTURE_CAMERA_IP: "192.168.1.100"     # IP della tua PC530
         VICTURE_LOCAL_IP:  "192.168.1.10"      # IP dell'host del bridge
         API_BIND:          "192.168.1.10"
         API_PORT:          "8765"
         VICTURE_DISCOVERY_PORT: "32345"
         VICTURE_REQUIRE_AUDIO:  "true"
         RTSP_URL: "rtsp://192.168.1.50:8554/victure"  # go2rtc/Frigate dove pubblicare
         TZ: "Europe/Rome"
       volumes:
         - ./private/camera.json:/app/private/camera.json:ro
         - ./private/rpc-suffix.bin:/app/private/rpc-suffix.bin:ro
   ```
   ```bash
   docker compose up -d
   ```
3. Se usi **Frigate/go2rtc**, aggiungi uno stream vuoto che riceve la pubblicazione
   (in `go2rtc: streams:` una voce con lo stesso nome usato in `RTSP_URL`, es. `victure:`).
4. In Home Assistant configura l'integrazione con **host, porta, token** del bridge e l'**URL
   dello stream** (vedi sotto).

### Metodo 2 — Add-on di Home Assistant (alternativo, più facile)

In alternativa, questo repository offre anche il bridge come **add-on di Home Assistant**, da
installare con pochi clic dall'Add-on Store (vedi la cartella [`victure-bridge/`](victure-bridge)).
Con l'add-on installato, quando aggiungi l'integrazione i campi **indirizzo, porta, token e
stream vengono precompilati automaticamente** leggendo le opzioni dell'add-on: ti basta confermare.

> ⚠️ Nota: anche con l'add-on resta necessaria la configurazione iniziale delle credenziali
> della tua telecamera.

## Installazione (HACS — repository personalizzato)

1. In Home Assistant: **HACS → menu (⋮) → Repository personalizzati**.
2. Incolla l'URL di questo repository e scegli categoria **Integration**.
3. Cerca **Victure PC530** in HACS e installalo.
4. Riavvia Home Assistant.
5. **Impostazioni → Dispositivi e servizi → Aggiungi integrazione → Victure PC530**
   e inserisci host, porta, token e URL dello stream del bridge.

## Uso della card

La card è registrata automaticamente dall'integrazione. In una dashboard:

```yaml
type: custom:victure-card
camera: camera.victure
```

Opzioni principali: `title`, `collapsible`, `collapsed: [...]`, `hide: [...]`,
`switch_style`, `select_style`, `position_style`, `graph_style`.

## Licenza

MIT — vedi [LICENSE](LICENSE).
