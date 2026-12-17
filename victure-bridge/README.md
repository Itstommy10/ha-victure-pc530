# Add-on: Victure PC530 Bridge

Bridge locale per la telecamera **Victure PC530**: parla con la telecamera sulla rete locale,
pubblica lo **stream RTSP** (verso go2rtc/Frigate) e offre l'**API HTTP** usata dall'integrazione
Home Assistant [Victure PC530](../README.md).

È un impacchettamento del progetto open source
**[victure-local](https://github.com/zrre/victure-local)** di Zarko Nebrigic (licenza MIT) —
vedi [NOTICE](NOTICE). Questo add-on **non** contiene credenziali: le inserisci tu nelle opzioni.

> Prima di usarlo serve la **configurazione iniziale** descritta nel progetto originale, per
> ottenere `uid`, `uuid`, `secret` della tua telecamera e il file `rpc-suffix.bin` dalla tua
> copia di `libnooie.so`. Vedi la scheda **Documentation**.
