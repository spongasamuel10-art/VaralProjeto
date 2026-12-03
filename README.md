# Varal Inteligente R6 — Controle remoto via Firebase

**Comece por [`LEIA_PRIMEIRO_CONTROLE_REMOTO.md`](LEIA_PRIMEIRO_CONTROLE_REMOTO.md).**

- Site público: pasta `site_online/` com Firebase Auth + Realtime Database.
- Firmware ESP32: pasta `src/` e `include/`, compilado via PlatformIO.
- Regras de segurança: `database.rules.json` (precisa inserir 2 UIDs).
- Deploy: `firebase.json` (Firebase Hosting).
- Controle local anterior e Node.js: preservados como recurso legado, **não necessários para acesso remoto**.

Antes de usar, preencha `include/secrets.h`, publique as regras com os UIDs corretos e grave o firmware. Por segurança, o motor inicia bloqueado até validação física.
