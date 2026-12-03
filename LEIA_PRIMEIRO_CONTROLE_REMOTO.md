# Varal Inteligente R6 — site e ESP32 funcionando pela internet

Esta versão preserva o visual anterior, dados de sensores, histórico, previsão do tempo, controle manual/automático e o acesso Wi-Fi local `Varal-SENAI`. O **site remoto não utiliza `localhost:3000` nem `192.168.4.1`**; utiliza **Firebase Authentication, Realtime Database e Hosting**. O computador não precisa ficar ligado.

**IMPORTANTE: o pacote contém o código modificado, mas NÃO é possível ativar a internet sem credenciais reais, UIDs e acesso ao seu console Firebase. Antes dessas configurações, não haverá controle remoto. A montagem, o motor e o firmware ainda precisam de validação presencial.**

## 1. Visão geral

```
Celular (Wi-Fi diferente ou 4G/5G)
   |  HTTPS e login Firebase Authentication
Site (Firebase Hosting) -- Firebase Realtime Database
                               | HTTPS autenticado (consulta ~1,5 s)
                            ESP32 conectada ao Wi-Fi 2,4 GHz COM internet
                               |
                         sensores + relés + motor
```

- Status e eventos: a ESP32 atualiza o banco periodicamente (~5 s).
- Comandos: o site grava em `dispositivos/varal-01/comando`; a ESP32 lê e só executa no loop de segurança, conferindo `boot_id`, horário do servidor e horário do clique (evita comandos enfileirados offline), idade máxima de 20 s, sensor de chuva, fins de curso, travas e tempo de motor.
- Confirmação: a ESP32 grava em `dispositivos/varal-01/resposta`. O site mostra sucesso/erro após confirmar.
- **PARAR remoto não substitui corte físico de emergência.** Se a internet cair, o comando remoto não chega; as proteções locais continuam funcionando.
- **`HARDWARE_VALIDADO` começa em `false`**: movimentação e modos ficam bloqueados até a validação física (PARAR e limpar histórico continuam disponíveis).

## 2. No Console Firebase — configurar antes de usar

Projeto existente identificado nos arquivos recebidos: `projeto-varal-ca245`. Confira se é o mesmo projeto no Firebase Console. Se não for, substitua a configuração pública em `site_online/config.js` e em `include/firebase_public.h`.

### 2.1 Authentication

1. Firebase Console → **Authentication → Sign-in method** → ative **Email/Password**.
2. Authentication → **Users → Add user**: crie uma conta **EXCLUSIVA para a ESP32** (um e-mail válido no formato escolhido e senha forte). Copie o UID atribuído a ela.
3. Crie a **conta do operador** em **Users → Add user** ou pelo botão **Criar conta** do site já publicado. Copie o UID da conta do operador. **Não use a mesma conta para operador e ESP32.**
4. Contas criadas anteriormente pelo servidor local Node.js **não migram automaticamente**. Caso use o mesmo e-mail, será necessário criar uma nova conta no Firebase Authentication.

### 2.2 Realtime Database e regras

1. Firebase Console → **Realtime Database**: confirme que o banco é `https://projeto-varal-ca245-default-rtdb.firebaseio.com`.
2. Abra `database.rules.json` e substitua **todas** as ocorrências de `SUBSTITUIR_UID_PROPRIETARIO` pelo UID da conta do operador e `SUBSTITUIR_UID_ESP32` pelo UID da conta exclusiva da ESP32.
3. No console Realtime Database → **Rules**, cole o JSON completo de `database.rules.json` e publique. Alternativa: `firebase deploy --only database --project projeto-varal-ca245` após substituir ambos os UIDs.
4. As regras começam **negando tudo** para outras contas, incluindo contas recém-cadastradas. Se quiser mais operadores, adapte explicitamente a regra; não libere acesso público.
5. Os UIDs são identificadores, não senhas. Nunca coloque a senha da ESP32 no site, em `config.js`, no banco nem no Hosting.

### 2.3 Domínios autorizados

Firebase Authentication → Settings → Authorized domains: adicione o domínio externo caso não esteja cadastrado, principalmente se publicar fora do Firebase Hosting (como GitHub Pages). No Hosting do projeto, os domínios padrão do Firebase normalmente já estão configurados.

## 3. Configurar a ESP32 no VS Code / PlatformIO

1. Abra a pasta `Varal_SENAI_R5L_Clima_Real` (onde está `platformio.ini`).
2. Edite `include/secrets.h` com:

```cpp
constexpr char WIFI_CASA_SSID[] = "SUA_REDE_2_4_GHZ";
constexpr char WIFI_CASA_SENHA[] = "SENHA_DO_WIFI";
constexpr char FIREBASE_EMAIL_DISPOSITIVO[] = "conta-da-esp32@exemplo.com";
constexpr char FIREBASE_SENHA_DISPOSITIVO[] = "SENHA_DA_CONTA_ESP32";
```

3. No `include/config.h`, troque `SENHA_WIFI = "alterar12345"` por uma senha forte para o AP local `Varal-SENAI`. O firmware impede os comandos locais com a senha padrão (PARAR continua disponível). A conexão do Firebase independe do AP local.
4. A rede precisa ter **internet e ser compatível com ESP32 (2,4 GHz)**. Rede corporativa com login de portal/captive portal ou WPA2-Enterprise pode não funcionar com `WiFi.begin()` simples; para teste, use hotspot 2,4 GHz do celular ou roteador doméstico.
5. No arquivo `include/config.h`, confirme que `HARDWARE_VALIDADO = false`. **Primeiro teste sem alimentar o motor**.
6. Com USB conectado, em PlatformIO execute **Build** e **Upload** (equivalente a `pio run` e `pio run -t upload`). Se quiser manter a interface local gravada na ESP32, use **Upload Filesystem Image** (`pio run -t uploadfs`). O site remoto do Hosting **não depende** de gravar o LittleFS.
7. Abra **Serial Monitor a 115200**. Verifique as mensagens `[Wi-Fi]` e `[Firebase]`. Configure as regras antes de concluir o teste.
8. Com o sistema físico validado (relés, alimentação, dois fins de curso, sensor, sentido, tempo máximo, **corte de emergência**), mude **somente então** `HARDWARE_VALIDADO = true` e grave o firmware novamente. O motor jamais deve ser alimentado para investigar um erro de software.

**Os pinos de controle e a lógica de sensores da versão recebida foram preservados.** Esta revisão não substitui testes de montagem nem garante que a fiação real corresponda ao esquema.

## 4. Publicar o site e acessar de qualquer lugar

A pasta publicada é `site_online/`. **Não execute o servidor antigo nem `INICIAR_NO_SENAI.bat` para o site remoto**: o Node.js em `servidor/` é a versão local legada, mantida apenas como referência.

No terminal, na pasta principal do projeto:

```sh
npm install -g firebase-tools
firebase login
firebase deploy --only hosting --project projeto-varal-ca245
```

Depois abra o endereço mostrado pelo Firebase Hosting, normalmente `https://projeto-varal-ca245.web.app` se esse site padrão existir no projeto. Faça login com a conta do **operador**. O app lê o status e envia comandos pelo banco: celular e ESP32 podem estar em redes diferentes.

Para atualizar **regras** posteriormente (depois de substituir UIDs):

```sh
firebase deploy --only database --project projeto-varal-ca245
```

**Se preferir manter o site em outro serviço HTTPS**, publique apenas os arquivos de `site_online/` e configure o domínio autorizado no Firebase Authentication. Evite abrir o HTML como `file://`.

## 5. Teste em segurança

1. Com **motor desligado fisicamente**, ligue a ESP32 à rede 2,4 GHz com internet.
2. Verifique no Realtime Database: `dispositivos/varal-01/status`, com `boot_id` e `atualizado_em` sendo atualizados. Se não aparecer, verifique Serial Monitor, dados de `secrets.h` e UID nas regras.
3. Abra o site em outro Wi-Fi ou **4G/5G**, faça login e confira “ESP32 online via Firebase”.
4. Pressione **PARAR**. Veja a confirmação em `dispositivos/varal-01/resposta`. Isso valida a comunicação sem movimentar o motor.
5. Com hardware ainda não validado, a interface manterá botões de movimento bloqueados. **Não contorne essa trava para acelerar a demonstração**.
6. Com o hardware aprovado e a alimentação segura, valide os movimentos supervisionados. Teste perda de Wi-Fi, chuva durante extensão, fim de curso e falha de tempo máximo.

## 6. Solução de problemas

| Sintoma | Causa provável / ação |
|---|---|
| `Firebase` status sem atualização | Rede Wi-Fi sem internet, hora NTP não sincronizada, credencial do dispositivo inválida ou regras bloqueando o UID |
| Login com erro `auth/operation-not-allowed` | Habilite Email/Password em Authentication |
| `Permission denied` após o login | UID do operador não está autorizado em `database.rules.json` publicado |
| `Permission denied` no Serial Monitor | UID da ESP32 não confere com o configurado nas regras |
| Site online, ESP32 offline | A ESP32 não alcança a internet; a rede AP `Varal-SENAI` **não fornece internet** por si só |
| Botões de movimento bloqueados | Isso é intencional: `HARDWARE_VALIDADO=false` até testes físicos concluídos |
| Comando expirou / sem resposta | ESP32 offline, token/configuração inválidos, atrasos de rede ou `boot_id` antigo; confira status e eventos antes de repetir |
| Clima não aparece | O navegador não conseguiu consultar Open-Meteo; sensores continuam independentes |
| Build não inicia | Instale a extensão PlatformIO para VS Code. A dependência ArduinoJson será obtida pelo PlatformIO ao compilar |

## Arquivos fundamentais

- `src/main.cpp` — segurança local, API local e aplicação de comandos remotos no loop principal.
- `include/firebase_cloud.h` — login da conta ESP32 no Firebase, sincronização e comandos HTTPS na tarefa separada.
- `include/firebase_public.h` — API key e endereço público do banco.
- `include/secrets.h` — preencher Wi-Fi e credenciais da conta de dispositivo (não publicar).
- `include/config.h` — mapeamento de hardware e trava inicial de movimentação.
- `site_online/index.html`, `online.js`, `style.css`, `config.js` — site remoto completo.
- `database.rules.json` — regras do banco com UIDs do operador e da ESP32.
- `firebase.json` — configuração de deploy do Hosting e regras.

**Testes:** foram realizadas verificações estáticas e de JavaScript. Não foi possível compilar firmware PlatformIO nem testar hardware/Firebase real sem a ESP32, conexão e credenciais. Use Build no seu PC antes de gravar.
