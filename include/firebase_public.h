#pragma once
// Identificadores do projeto Firebase: dados publicos de configuracao.
// A API key NAO e uma senha: seguranca depende do Firebase Auth + regras RTDB.
constexpr char FIREBASE_API_KEY[] = "AIzaSyB_XFnOJnRahnnjPTtxTTUQD2ndR455KGo";
constexpr char FIREBASE_DATABASE_URL[] = "https://projeto-varal-ca245-default-rtdb.firebaseio.com";
constexpr char FIREBASE_DEVICE_ID[] = "varal-01";
constexpr unsigned long FIREBASE_INTERVALO_MS = 5000UL; // status 5 s
constexpr unsigned long FIREBASE_COMANDO_POLL_MS = 1500UL; // busca comando remoto
constexpr unsigned long FIREBASE_COMANDO_MAX_IDADE_MS = 20000UL; // ignora comandos antigos
