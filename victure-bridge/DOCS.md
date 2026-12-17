# Victure PC530 Bridge — Documentazione

## Prerequisiti (una volta sola)

Le credenziali della telecamera e il file `rpc-suffix.bin` si ottengono con la procedura del
progetto originale **[victure-local](https://github.com/zrre/victure-local)**:

- `uid`, `uuid`, `secret`: dalle API del produttore con il tuo account (strumenti `tools/` del
  progetto originale).
- `rpc-suffix.bin`: estratto dalla **tua** copia di `libnooie.so` (presa dalla tua app/SDK
  autorizzata). La libreria originale non viene ridistribuita qui.

Converti `rpc-suffix.bin` in base64 e incollalo nell'opzione `rpc_suffix_b64`:

```bash
base64 -w0 rpc-suffix.bin
```

## Opzioni

| Opzione | Significato |
|---|---|
| `camera_ip` | IP della PC530 in rete locale |
| `local_ip` | IP dell'host Home Assistant (questo server) |
| `api_port` | Porta dell'API HTTP (default 8765) |
| `api_token` | Token Bearer che userà l'integrazione (scegline uno) |
| `uid` / `uuid` / `secret` | Credenziali della telecamera |
| `rtsp_url` | Dove pubblicare lo stream (es. il go2rtc di Frigate) |
| `discovery_port` | Porta di discovery P2P (default 32345) |
| `require_audio` | Richiede pacchetti audio per considerare la camera "sana" |
| `tz` | Fuso orario |
| `rpc_suffix_b64` | `rpc-suffix.bin` in base64 |

## Collegare l'integrazione

Dopo aver avviato l'add-on, aggiungi l'integrazione **Victure PC530**: i campi
**indirizzo, porta, token e stream** sono già **precompilati** leggendo le opzioni di questo
add-on (`local_ip`, `api_port`, `api_token`, `rtsp_url`). Ti basta premere **Invia**.

Se preferisci inserirli a mano:

- **Indirizzo del bridge**: l'IP di questo host Home Assistant (`local_ip`)
- **Porta**: il valore di `api_port` (default 8765)
- **Token**: lo stesso `api_token` impostato qui
- **URL stream RTSP**: lo stesso `rtsp_url` (o lo stream go2rtc/Frigate che lo riceve)

## Note

- L'add-on usa la **rete host** (serve per la scoperta P2P della telecamera).
- Se usi Frigate/go2rtc, ricordati di aggiungere lo stream vuoto che riceve la pubblicazione.
