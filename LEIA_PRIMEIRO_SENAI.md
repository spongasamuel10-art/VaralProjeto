# Varal Inteligente — R5L (clima meteorológico + integração SENAI)

Esta revisão preserva o visual da captura de referência e os comandos seguros da integração R5I; o cartão de clima utiliza agora previsão meteorológica externa, em vez de mostrar o tempo continuamente seco da ESP32.

## Rodar no computador do SENAI

1. Conecte o computador ao Wi-Fi **Varal-SENAI**; ligue a ESP32.
2. No VS Code, abra a pasta **Varal_SENAI_R5L_Clima_Real**.
3. No terminal: `cd .\servidor` e `npm.cmd start`. Não é necessário PlatformIO para mudar apenas o site do computador.
4. Abra `http://localhost:3000` e entre na conta. Se for um novo computador, cadastre uma conta nova.
5. Confira **ESP32 Online**. Dados são consultados da API local, por meio do servidor Node.js.

Se já havia uma conta na versão R5I no mesmo computador e desejar mantê-la, primeiro feche o servidor antigo e copie a pasta `servidor/storage/` da versão antiga para a nova, antes de iniciar o novo servidor. Não compartilhe essa pasta publicamente.

## O que a referência visual significa

A tela reproduz o desenho da imagem. Com internet disponível no computador, o cartão meteorológico mostra **temperatura, condição atual, probabilidade de chuva e velocidade do vento** de Caxias do Sul via Open-Meteo. Sem internet, exibe valores indisponíveis. A telemetria refere-se à sessão atual da ESP32.

O botão **PARAR** fica sempre visível no cabeçalho do cartão. O botão **Limpar falha** e o aviso de corte físico ficam em **Segurança e diagnóstico**; em caso de falha, o diagnóstico se abre automaticamente. Movimentos seguem bloqueados por padrão no servidor até testar o hardware e configurar explicitamente `VARAL_PERMITIR_MOVIMENTO=1`.

## Atualizar a versão do site hospedado na ESP32 (opcional)

Depois, quando for conveniente, pode gravar apenas a pasta `data/` via PlatformIO → **Upload Filesystem Image**. Isso muda o visual do painel local, mas não substitui a autenticação do servidor Node.js. **Não é necessário regravar o firmware para testar o novo visual de `localhost:3000`.**

A PWA preserva `manifest.json`, ícones e Service Worker; requer contexto seguro para instalação completa. Em `localhost` é normalmente elegível; em `http://192.168.4.1` a instalação pode ser limitada pelo navegador.

O banco de contas `servidor/storage` é local e não é incluído neste ZIP.


## Cartão Clima Local — revisão R5L

- O cartão mostra temperatura, condição, probabilidade de chuva e vento de **Caxias do Sul**, obtidos pelo servidor Node.js na API Open-Meteo (é necessária conexão de internet no PC).
- A ESP32, conectada sozinha pela rede Wi-Fi `Varal-SENAI`, **não fornece internet**; portanto, sem outra rota de internet o cartão mostra **Previsão indisponível sem internet**. Isso é esperado e não impede o controle local.
- Para ter clima real ao mesmo tempo que o PC está conectado à ESP32, o PC precisa de uma conexão independente de internet (por exemplo Ethernet do SENAI) e de Wi-Fi para a ESP32. Se não houver internet, não inventamos os valores da imagem de referência.
- **O sensor de chuva da ESP32 continua sendo o único insumo para a automação**; a previsão da cidade é informativa e não controla o motor.
- O cartão do site local da própria ESP32 indica indisponibilidade da previsão, sem exibir tempo seco como se fosse temperatura.
- No computador do SENAI, abra a pasta `servidor`, execute `npm.cmd start` e depois acesse `http://localhost:3000`. Atualize com `Ctrl+F5`.
- Nenhuma nova gravação da ESP32 é necessária para ver o novo clima no painel `localhost:3000`. Para atualizar o site *que está na memória da ESP32*, use `Upload Filesystem Image`, mas ele continuará sem previsão externa enquanto estiver isolado da internet.
