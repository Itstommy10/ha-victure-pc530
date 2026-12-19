# Victure PC530 — Home Assistant

[![hacs][hacs-shield]][hacs-link]
[![GitHub Release][release-shield]][release-link]
[![License][license-shield]][license-link]
![Stars][stars-shield]
![Forks][forks-shield]
![Maintained][maintained-shield]

Integrazione custom per la telecamera **Victure PC530** in Home Assistant, con una **card
Lovelace dedicata** (`custom:victure-card`) servita direttamente dall'integrazione (nessuna
risorsa da aggiungere a mano).

## ⚡ Installazione rapida

**Integrazione (via HACS):**

[![Apri in HACS][my-hacs-badge]][my-hacs-link]

**Add-on del bridge (via Add-on Store):**

[![Aggiungi repository add-on][my-addon-badge]][my-addon-link]

> I pulsanti aprono **il tuo** Home Assistant e precaricano questo repository. Per l'integrazione:
> premi il pulsante → HACS lo aggiunge (categoria *Integration*) → installa → riavvia → aggiungi
> l'integrazione **Victure PC530**. Per l'add-on: premi il pulsante → aggiunge il repository
> all'Add-on Store → installa **Victure PC530 Bridge**.

## 📸 Screenshot

La card unica `custom:victure-card` — telecamera, comandi e impostazioni in un riquadro compatto di dimensione standard, con sezioni richiudibili:

<p align="center">
  <img src="images/card.png" alt="Card Victure PC530" width="460">
</p>

> _Lo sfondo del video è reso nero in questa immagine per privacy._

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

1. In Home Assistant: **HACS → menu (⋮) → Repository personalizzati** (o usa il pulsante in alto).
2. Incolla l'URL di questo repository e scegli categoria **Integration**.
3. Cerca **Victure PC530** in HACS e installalo.
4. Riavvia Home Assistant.
5. **Impostazioni → Dispositivi e servizi → Aggiungi integrazione → Victure PC530**
   e inserisci host, porta, token e URL dello stream del bridge (precompilati se usi l'add-on).

## Uso della card

La card è registrata automaticamente dall'integrazione. In una dashboard:

```yaml
type: custom:victure-card
camera: camera.victure
```

Opzioni principali: `title`, `collapsible`, `collapsed: [...]`, `hide: [...]`,
`switch_style`, `select_style`, `position_style`, `graph_style`.

### Con Frigate

Se la telecamera è anche in [Frigate](https://frigate.video) (integrazione Frigate installata),
la card aggiunge le funzioni di Frigate senza cambiare disposizione:

- **video**: resta quello della camera Victure (stesso collegamento di sempre, quindi i comandi PTZ
  restano visibili); eventi, clip, registrazioni e timeline arrivano da Frigate;
- **menu sopra il video** con diretta, clip, foto, registrazioni e timeline; miniature degli ultimi
  eventi a lato;
- **freccia a sinistra** sul video (come nelle altre card telecamere): apre la galleria delle clip;
  dentro una clip le frecce ai lati passano alla precedente/successiva e il **pulsante rosso** in alto a
  destra riporta alla diretta;
- **scritte sul video**: «Persona» quando Frigate vede qualcuno, ultimo avviso e descrizione AI
  (al massimo 4 righe, sopra la barra del titolo). Fuori dalla diretta scritte, zoom e kbit/s si
  nascondono per non coprire la galleria;
- **PTZ** con lo stile standard di advanced-camera-card, in basso a destra.

```yaml
type: custom:victure-card
camera: camera.victure_soggiorno
frigate_camera: camera.soggiorno          # la camera creata dall'integrazione Frigate
alert_entity: input_text.soggiorno_ultimo_avviso          # facoltativo: scritta sul video
description_entity: input_text.soggiorno_ultima_descrizione  # facoltativo: scritta sul video
```

Il nome della camera in Frigate viene preso da `frigate_camera` (`camera.soggiorno` → `soggiorno`).

### Sul telefono

Su schermi larghi fino a 600 px la card passa da sola a un layout compatto, per lasciare spazio al video:

- **menu a scomparsa**: sul video resta solo il pulsante con il diaframma; un tocco apre la fila con
  diretta, clip, foto, registrazioni, timeline, schermo intero e audio, un altro tocco la richiude;
- **niente barra del titolo né miniature** sul video in diretta (il nome è già nell'intestazione);
  nelle clip le miniature compaiono sotto il video;
- **scritte sotto il video**: «Persona», ultimo avviso e descrizione AI (2 righe, si apre tutta con un tocco);
- **kbit/s nell'intestazione**, accanto al nome;
- **PTZ più piccolo** in basso a destra, **zoom con due dita**, microfono piccolo in basso a sinistra;
- **interruttori su 2 colonne** con nomi brevi (Spia LED, Audio, Inseguimento, Telecamera).

Su PC e tablet la disposizione resta quella descritta sopra.

## ⭐ Storico stelle

[![Star History Chart](https://api.star-history.com/svg?repos=Itstommy10/ha-victure-pc530&type=Date)](https://star-history.com/#Itstommy10/ha-victure-pc530&Date)

## Licenza

MIT — vedi [LICENSE](LICENSE). Il bridge incluso nell'add-on è di Zarko Nebrigic
([victure-local](https://github.com/zrre/victure-local), MIT) — vedi [NOTICE](victure-bridge/NOTICE).

<!-- Badge -->
[hacs-shield]: https://img.shields.io/badge/HACS-Custom-41BDF5.svg
[hacs-link]: https://github.com/hacs/integration
[release-shield]: https://img.shields.io/github/v/release/Itstommy10/ha-victure-pc530?display_name=tag
[release-link]: https://github.com/Itstommy10/ha-victure-pc530/releases
[license-shield]: https://img.shields.io/github/license/Itstommy10/ha-victure-pc530
[license-link]: ./LICENSE
[stars-shield]: https://img.shields.io/github/stars/Itstommy10/ha-victure-pc530?style=flat
[forks-shield]: https://img.shields.io/github/forks/Itstommy10/ha-victure-pc530?style=flat
[maintained-shield]: https://img.shields.io/maintenance/yes/2026
[my-hacs-badge]: https://my.home-assistant.io/badges/hacs_repository.svg
[my-hacs-link]: https://my.home-assistant.io/redirect/hacs_repository/?owner=Itstommy10&repository=ha-victure-pc530&category=integration
[my-addon-badge]: https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg
[my-addon-link]: https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2FItstommy10%2Fha-victure-pc530
