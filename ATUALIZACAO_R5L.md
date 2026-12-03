# Revisão R5L — corrigido cartão de clima

## Problema corrigido
O antigo cartão mostrava `482 s` / `Tempo contínuo sem chuva`, porque a função de atualização da ESP32 sobrescrevia o clima com o contador `seco_ms`.

## Solução
- O cartão agora exibe °C, condição meteorológica, probabilidade de precipitação (%) e vento (km/h).
- Uma rota protegida `/api/clima` no Node.js consulta o Open-Meteo para Caxias do Sul, com cache de 10 minutos.
- Dados meteorológicos e os sinais de chuva física da ESP32 são **independentes**: previsão nunca comanda o motor.
- Em modo totalmente offline (PC conectado só ao Wi-Fi `Varal-SENAI`), o cartão informa `Previsão indisponível sem internet`; não exibe números inventados.
- Se a internet cair após uma consulta, informações antigas podem ser exibidas, marcadas como desatualizadas.
- PWA, cadastro, login, status da ESP32, comandos e bloqueios de segurança foram preservados.

## Instalar no computador do SENAI
1. Pare o Node anterior com `Ctrl+C`.
2. Extraia este ZIP em nova pasta. Abra o projeto no VS Code.
3. No terminal, entre na pasta `servidor` (`cd .\servidor`) e execute `npm.cmd start`.
4. Abra http://localhost:3000 e faça login. Faça `Ctrl+F5` no navegador para limpar versões antigas.
5. O cartão mostra clima real somente se o computador conseguir acessar a internet ao mesmo tempo em que consulta a ESP32.
6. Não precisa regravar a ESP32 para atualizar o site de `localhost:3000`.

Para atualizar a versão visual hospedada **na própria ESP32**, pode gravar `data/` via PlatformIO → Upload Filesystem Image. Essa versão ficará sem previsão meteorológica externa enquanto a rede da ESP32 estiver isolada da internet.
