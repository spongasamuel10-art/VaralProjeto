# Varal SENAI — continuação (2 de dezembro de 2026)

## O que está neste pacote

- Projeto completo R6 da ESP32 e `site_online` (publicado anteriormente em https://projeto-varal-ca245.web.app).
- `include/firebase_cloud.h`: última versão compartilhada na conversa (com diagnóstico HTTP/TLS e mensagem de hora UTC via NTP).
- `include/firebase_ca.h`: última versão compartilhada, com cinco certificados CA para testar validação TLS.
- `database.rules.json`: regras reconstruídas conforme as alterações feitas na conversa (leitura de status, eventos, comandos e respostas por usuário autenticado; escrita de comandos por usuário autenticado). **Não são cópia literal das regras já publicadas, pois os UIDs completos não estão disponíveis neste pacote.** Substituir `SUBSTITUIR_UID_ESP32` pelo UID correto antes de publicar regras; a conta da ESP32 deve continuar sendo a única com escrita em status, eventos e resposta.
- `include/secrets.h`: quatro campos deliberadamente vazios. Precisam ser preenchidos localmente; jamais publique esse arquivo com senhas.

## Último diagnóstico confirmado

A ESP32 tinha recebido firmware R6, conectou ao roteador do celular, obteve IP local, sincronizou hora UTC corretamente, mas apresentou `HTTP -1` e `X509 - Certificate verification failed` ao autenticar no Firebase. O `firebase_ca.h` atualizado foi enviado em seguida, mas ainda **não foi compilado/gravado/testado** na placa.

## Próximos passos no computador do SENAI

1. Abra esta pasta no VS Code; confira o arquivo `platformio.ini`.
2. Configure em `include/secrets.h` o Wi-Fi 2,4 GHz com internet e as credenciais da conta exclusiva da ESP32. Atenção: credenciais publicadas anteriormente na conversa devem ser trocadas. Não envie senhas ou prints com senhas.
3. Com **apenas a ESP32 no USB** e sem motor/relés/fonte externa, compile com PlatformIO: `platformio run -e esp32dev`.
4. Confirme a porta COM atual (ela pode diferir da COM40 utilizada ontem). Depois grave: `platformio run -e esp32dev -t upload --upload-port COMXX` (substituir COMXX).
5. Abra monitor serial 115200 e confira NTP, autenticação e mensagens TLS, sem mostrar tokens.
6. Somente após validar HTTPS, comandos, fim de curso, chuva e proteções, liberar o movimento do motor em bancada supervisionada.

## Cuidados

- `SUCCESS` na compilação apenas comprova que o firmware compilou, não que o Firebase ou o varal funcionem.
- O site remoto foi configurado para permitir comandos a **qualquer usuário autenticado**, conforme preferência informada. Isso é arriscado em um equipamento físico: use contas controladas, imponha limites de autorização e mantenha parada de emergência física antes de habilitar o motor.
- Não execute `INICIAR_NO_SENAI.bat` para este fluxo; o aplicativo remoto é servido pelo Firebase Hosting.
- Se usar outro computador, um ZIP original não recupera automaticamente alterações feitas no `secrets.h` do PC anterior.
