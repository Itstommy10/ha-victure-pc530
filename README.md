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

## Requisiti

Questa integrazione dialoga con un **bridge locale** che espone l'API HTTP della PC530
(endpoint `/health`, `/setting`, `/ptz`, `/ir`, `/speak`, `/zone`, `/schedule`, `/state`)
e pubblica lo stream RTSP della telecamera.

Puoi fornire il bridge in due modi:

1. **Bridge già attivo in rete** (per esempio accanto a Frigate / go2rtc): in
   configurazione indichi semplicemente **host, porta, token e URL dello stream**.
2. **Bridge installato da te** come container/servizio sulla tua rete (o, in prospettiva,
   come add-on di Home Assistant) e poi punti l'integrazione al suo indirizzo.

Il bridge non è incluso in questo repository. Il bridge di riferimento è il progetto
open source **victure-local** di Zarko Nebrigic (licenza MIT):
<https://github.com/zrre/victure-local>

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
