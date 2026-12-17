# Pi Mobile

Seu **pi** local, no seu bolso. Uma extensão do pi + um app (PWA instalável e APK Android) que conversa com suas sessões do pi pela rede local (Wi‑Fi), sem nuvem.

<p align="center">
  <img src="docs/screens/29-real-image-reply.png" width="240" alt="Prompt com imagem anexada e resposta real" />
  <img src="docs/screens/20-saved-sessions.png" width="240" alt="Sessões ativas + sessões salvas por pasta" />
  <img src="docs/screens/16-slash-commands.png" width="240" alt="Paleta de comandos /" />
  <img src="docs/screens/30-real-custom-image-link.png" width="240" alt="Imagem, link clicável e mensagem de extensão" />
</p>

---

## Como funciona

```
┌────────────────────┐        Wi‑Fi / LAN         ┌──────────────────────────────────┐
│  Celular           │  WS /ws  (token/código)   │  hub  (Node, zero deps)  :8787   │
│  PWA ou APK        │  ◄──────────────────────►  │  serve o app + relay + sessões   │
└────────────────────┘                            └───────────┬──────────────────────┘
                                                              │
                        ┌─────────────────────────────────────┼───────────────────────────┐
                        │ WS /ext (loopback)                   │ JSONL RPC (stdio)         │
                ┌───────┴────────┐                    ┌────────┴─────────┐                │
                │ pi no terminal │                    │ pi gerenciado    │  ...           │
                │ extensão       │                    │ pi --mode rpc    │  (1 por sessão │
                │ pi-mobile      │                    │ (hub é o dono)   │   criada no    │
                └────────────────┘                    └──────────────────┘   celular)     │
```

Existem dois tipos de sessão, ambos aparecem juntos na lista do app:

- **Sessões do terminal** — você roda `pi` normalmente; a extensão (`extension/index.ts`) conecta a sessão ao hub e transmite ao vivo mensagens, raciocínio, ferramentas, status e pedidos de UI. Você conversa, dá *steer*, interrompe e compacta pelo celular. Diálogos de outras extensões (`confirm/select/input/editor`) continuam sendo respondidos no terminal, e o app mostra o aviso “O pi precisa de você no terminal”.
- **Sessões do hub** — iniciadas pelo celular em **Nova sessão**. O hub sobe um `pi --mode rpc` na pasta escolhida e fala o protocolo RPC diretamente. Além de tudo acima, **os diálogos aparecem no celular** (confirmar/cancelar, escolher opção, digitar texto/editor) e dá para **encerrar a sessão** pelo app. Notificações (`ctx.ui.notify`) viram toasts.

O **hub** (`hub/hub.mjs`) é Node puro, sem dependências: HTTP + WebSocket (RFC 6455) próprios, serve o app compilado (`web/dist`), mantém a lista de sessões e o transcript de cada uma para quem entra no meio do caminho.

## Instalar e usar

Requisitos: Node 22+, pi instalado (`pi --version`).

```bash
cd ~/code-projects/pi-mobile-app
npm install                    # dev deps (playwright) para os testes
npm --prefix web install
npm run build                  # compila o app para web/dist

node scripts/install-extension.mjs   # registra a extensão no ~/.pi/agent/settings.json
```

Depois é só usar o pi normalmente, em qualquer projeto:

```bash
pi
```

Dentro do pi, rode:

```
/mobile
```

O terminal mostra o link e o código de pareamento, por exemplo:

```
📱 Pi Mobile — abra no celular conectado à mesma rede Wi-Fi:
http://192.168.0.10:8787/#pair=ABC123

Código de pareamento: ABC123
```

No celular (mesma rede Wi‑Fi):

1. Abra o link com `#pair=...` — o pareamento é automático; ou abra `http://192.168.0.10:8787`, digite o código e toque em **Conectar**.
2. **PWA**: toque em *Adicionar à tela de início* (Chrome: menu ⋮ → *Instalar app*; iOS Safari: Compartilhar → *Adicionar à Tela de Início*).
3. Escolha a sessão e converse. Se o pi estiver trabalhando, novas mensagens vão como **steer**; o botão ■ interrompe.
4. Para começar algo novo pelo celular, toque em **Nova sessão** (lista de projetos recentes + caminho livre) e dê um nome. Se o pi pedir uma aprovação, ela aparece como um painel no app.

> O app depende de estar na mesma rede do computador onde o pi roda. Para acesso fora de casa, use uma VPN (ex.: Tailscale — o IP `100.x` aparece na lista do `/mobile`).

### App Android (APK)

O shell nativo em `native/` (Capacitor 7) empacota o mesmo app React. APK debug pronto em `dist/pi-mobile-debug.apk` (assinado com a chave debug — para sideload, não para a Play Store).

**Baixar no celular:** com o hub rodando, abra `http://<ip-do-computador>:8787/pi-mobile.apk` no navegador do celular (ou toque em *Baixar app Android (APK)* na tela de pareamento do app web). O hub serve o APK direto da pasta `dist/`. Cópia também em `Home/Downloads` do app Arquivos do Umbrel.

```bash
npm run apk        # gera ícones, compila web, cap sync, gradlew assembleDebug → dist/pi-mobile-debug.apk
adb install -r dist/pi-mobile-debug.apk   # ou copie o APK para o celular
```

No app nativo, a tela de pareamento pede o endereço do computador (`http://<ip-da-lan>:8787`) e o código mostrados por `/mobile` no pi. Requisitos para recompilar: Android SDK (platform 35) e JDK 21 (`JAVA_HOME`; o script usa `~/.local/share/jdk21` se existir).

## O que dá para fazer no app

- **Sessões ativas**: nome (ou pasta do projeto), prévia limpa da última mensagem, modelo, status (`ocioso`, `trabalhando`, `aguardando você`), tempo desde a última atividade.
- **Chat ao vivo**: streaming token a token, bloco de **raciocínio** recolhível, markdown completo (títulos, listas, tabelas, blocos de código com *Copiar*, código inline), imagens e **links clicáveis** — tocar num link abre o navegador do sistema (no APK por `Intent.ACTION_VIEW` de um plugin nativo, com Capacitor Browser como reserva) ou uma nova aba no PWA, sem tirar o app da conversa. Links em markdown, em blocos de raciocínio e em saídas de ferramentas são clicáveis; mensagens do usuário também renderizam markdown.
- **Imagens como no pi**: anexos enviados pelo usuário, imagens em resultados de ferramentas (ex.: `read` de um PNG) e imagens em mensagens customizadas de extensões aparecem inline na conversa; tocar amplia em tela cheia (lightbox), com `Esc` ou toque fora para fechar. Imagens em markdown também são renderizadas.
- **Anexar imagens nos prompts**: toque no botão de imagem do composer (abre galeria/câmera), cole do clipboard ou arraste o arquivo. Até 4 imagens por mensagem (PNG, JPEG, WebP ou GIF), com prévias e botão de remover. Imagens pequenas vão intactas; grandes são redimensionadas para até 1600 px e comprimidas no celular antes de enviar. Funciona nas sessões do hub e nas do terminal, inclusive junto com *steer*.
- **Ferramentas**: cada chamada vira um cartão expansível com ícone, argumentos, saída ao vivo, status (executando / ok / erro) e duração; `bash` mostra a última linha da saída enquanto roda; resultados com imagem mostram a imagem no cartão.
- **Controle**: enviar mensagem, *steer* durante execução, interromper (abort), compactar contexto.
- **Comandos `/` como no pi**: digite `/` e escolha na paleta. Aparecem os comandos da sua sessão do pi (extensões, prompt templates, skills — via `get_commands`) e os atalhos do app: `/new` (nova sessão nesta pasta), `/resume` (abrir sessão salva), `/model` (picker com busca nos modelos configurados), `/thinking` (nível de raciocínio), `/compact [instruções]`, `/name <nome>` e `/abort`. Digitar `/nome args` e enviar também funciona; o que não é atalho do app vai direto para o pi (comandos de extensão/skill/template são executados pelo pi).
- **`@` arquivos do projeto**: digite `@` (ou `@parcial`) no campo de mensagem para buscar arquivos da pasta da sessão (busca fuzzy, respeita `.gitignore` via `git ls-files`, fallback para varredura quando não é repo). Toque para inserir `@caminho/relativo` na mensagem, igual ao editor do pi.
- **Sessões salvas da pasta**: a tela inicial lista todas as sessões salvas do pi, agrupadas por pasta (nome, prévia, modelo, nº de mensagens, há quanto tempo, selo *ao vivo* quando está rodando). Toque em uma para abrir: se estiver viva, só seleciona; se não, o hub sobe um `pi --mode rpc --session <arquivo>` e carrega o transcript completo. `/resume` abre essa lista filtrada pela pasta da sessão atual.
- **Nova sessão pelo celular**: escolha um projeto recente (vindos dos seus transcripts) ou digite a pasta, nomeie e comece; o hub sobe o pi em modo RPC. Sessões do hub mostram **Encerrar sessão** no menu lateral.
- **Diálogos no celular** (sessões do hub): `confirm` vira Cancelar/Confirmar; `select` vira lista de opções; `input` e `editor` viram campo de texto com contagem regressiva quando o pi tem timeout; notificações viram toasts.
- **Sessões continuam em segundo plano**: as sessões rodam no computador (hub/`pi`), não no celular. Pode minimizar o app, trocar de app, apagar a tela ou perder a conexão: o `pi` continua trabalhando; ao voltar, o app reconecta e re-sincroniza o transcript completo.
- **Notificação quando a sessão termina**: quando uma execução conclui, o hub enfileira uma notificação (`título` + prévia da resposta/erro) e transmite para os apps conectados. Com o app aberto, aparece um toast; no Android com o app em segundo plano, um **serviço em primeiro plano** (`BackgroundWatchService`, tipo `dataSync`) consulta a fila a cada 3 s e publica uma notificação do sistema (canal “Sessões do pi”), com cursor compartilhado para não repetir avisos; ao voltar ao app o serviço para e o WS reconecta. O app pede permissão de notificações (Android 13+). No PWA, cai no toast e, se a aba estiver oculta e houver permissão, em `Notification` do navegador; ao reconectar, notificações perdidas são recuperadas via `notifications_since`.
- **Reconexão automática**: se o Wi‑Fi cair, o hub reiniciar ou você trocar de rede, o app reconecta e re-sincroniza o transcript; a extensão re-sobe o hub sozinha se ele morrer. Notificações perdidas durante a desconexão são buscadas de volta pelo cursor (`notifications_since`).
- **Aviso de UI bloqueante**: em sessões do terminal, quando o pi pede algo via `ctx.ui.*`, o app mostra “O pi precisa de você no terminal” com o tipo e título do pedido.

## Segurança

- O hub escuta em `0.0.0.0:8787` (ajustável com `PI_MOBILE_PORT`). O app e o WebSocket do celular exigem **token de 32 hex** ou o **código de pareamento** de 6 caracteres; conexões sem credencial válida são recusadas.
- O estado fica em `~/.pi/agent/mobile-bridge/` (`token`, `state.json`, `hub.log`), com permissão `0600`. O token é estável entre reinícios do hub.
- Conexões de extensão em `/ext` são aceitas de `localhost`; o app só entra com token/código.
- Cada sessão do hub só aceita `create_session`/`close_session`/diálogos com o token da conexão autenticada; o hub só sobe `pi` em pastas existentes escolhidas por quem já está autenticado.
- `GET /notifications` também exige token/código; o serviço em segundo plano do APK guarda o endereço e o token no armazenamento privado do app (`SharedPreferences`) só para consultar essa fila e nunca envia nada para fora da rede.
- Nada sai da rede local — sem telemetria, sem nuvem. Use apenas em redes confiáveis (ou atrás de VPN).

## Desenvolvimento

```bash
npm run build          # compila web/dist
npm run hub            # roda o hub manualmente (porta 8787)
npm run dev:web        # Vite dev server (proxy /ws e /health → 8787)
npm run apk            # build do APK Android (Capacitor + Gradle)

npm run test:visual    # 35 checks + screenshots determinísticos em docs/screens/
npm run test:e2e       # pi real em modo RPC + modelo real: 61 checks
npm run test:browser   # UI real no Chrome móvel com pi real: 23 checks
npm run test:native    # origem nativa (Capacitor http://localhost) + CORS + plugin nativo: 7 checks
```

- `scripts/visual-check.mjs`: sobe um hub isolado (porta 8799, estado em `.tmp/`), com um armazenamento de sessões salvas fixture, simula três sessões do pi (incluindo uma aguardando confirmação) e valida pareamento, lista de ativas + **sessões salvas por pasta**, chat, **imagem anexada no prompt**, **imagem em resultado de ferramenta**, **link do markdown abrindo fora do app**, **link em bloco de raciocínio**, **toast de sessão terminou**, **lightbox de imagem**, drawer, streaming, ferramentas, **abort**, **diálogo respondido**, **nova sessão**, e as paletas: **`/` comandos**, **`@` arquivos**, **`/resume`**, **`/name`** e **picker de modelo**. Gera as capturas 01–20 e 25–27 em `docs/screens/` (o toast de conclusão aparece na 06).
- `scripts/e2e-test.mjs`: sobe o **pi de verdade** (`pi --mode rpc --no-session -e extension/index.ts`) com `PI_CODING_AGENT_SESSION_DIR` isolado, verifica auto-start do hub, attach da sessão do terminal, prompt real com streaming, **prompt com imagem pelo caminho da extensão** (bloco `image` chega ao pi real e o modelo responde), snapshot do transcript, recusa de código errado, **recuperação após matar o hub** (extensão re-spawna e re-anexa), **criação de sessão gerenciada** pelo protocolo do app, prompt real na sessão gerenciada + **prompt com imagem no RPC gerenciado**, **notificação de conclusão com prévia**, **endpoint HTTP `/notifications`** (fila, baseline, token inválido), **diálogos reais (`/asktest`: confirm → select → input) respondidos pelo protocolo**, **`list_commands`/`list_models`/`set_name`/`set_thinking_level`**, **busca de `@` arquivos**, **`list_sessions` da pasta** (histórico + sessão viva) e **`resume_session`** de uma sessão salva (transcript e nome carregados, depois encerrada), **sessão continua rodando sem app conectado** (prompt aceito, app desconecta, conclusão enfileira notificação, reconexão recebe `notifications_since` + transcript com a resposta) e **encerramento da sessão gerenciada**.
- `scripts/native-origin-test.mjs`: simula a origem do WebView do Capacitor Android (`http://localhost`, `androidBridge`, cabeçalhos do plugin `PiBackground` e `nativePromise`) contra o hub em outra origem; valida o campo de endereço vazio, o pareamento cross-origin (CORS no `/health` + WebSocket), **link do markdown abrindo via `openUrl` nativo sem navegar o WebView**, **configuração do watcher + pedido de permissão de notificação**, **notificação de sessão terminada postada pelo plugin nativo quando o app está oculto**, **cursor compartilhado** e a ausência de erros de console.
- `scripts/browser-managed-test.mjs`: navegador real (mobile Chrome) contra pi real: cria uma sessão pela folha “Nova sessão”, testa **`@`** (lista arquivos reais da pasta e insere `@notes.txt`), **`/`** (paleta com built-ins + comandos do pi, escolher `/name` e renomear de verdade via RPC), **`/model`** (picker com o catálogo real), **anexa uma imagem pelo composer e envia com o prompt** (prévia, bubble com imagem, resposta real “imagem-ok”, **toast de sessão terminou**), **`/resume`** (sessão salva com selo “ao vivo”), **comando de extensão `/imgtest`** (mensagem custom com imagem + link; imagem inline e link abrindo fora do app), conversa com o modelo real, responde os diálogos reais pelo UI (confirmar → escolher → digitar), vê o toast da extensão e encerra a sessão pelo drawer. Gera as capturas 21–24 e 28–30 em `docs/screens/` (o toast de conclusão aparece na 29).
- `scripts/gen-icons.mjs` / `scripts/gen-android-icons.mjs`: ícones PWA e Android a partir do SVG da marca (Chrome headless).
- `scripts/install-extension.mjs [--remove]`: adiciona/remove a extensão em `~/.pi/agent/settings.json` (com backup).
- `scripts/build-apk.sh`: build completo do APK (inclui os plugins Java `PiBackgroundPlugin` e o serviço `BackgroundWatchService` em `native/android/app/src/main/java/com/pimobile/app/`).

### Variáveis de ambiente

| Variável | Padrão | Função |
| --- | --- | --- |
| `PI_MOBILE_PORT` | `8787` | Porta do hub |
| `PI_MOBILE_HOST` | `0.0.0.0` | Interface de escuta do hub |
| `PI_MOBILE_STATE_DIR` | `~/.pi/agent/mobile-bridge` | Estado (token, state.json, log) |
| `PI_MOBILE_HUB_PATH` | `<repo>/hub/hub.mjs` | Caminho do hub usado pela extensão |
| `PI_MOBILE_PI_BIN` | wrapper do pi / `pi` no PATH | Binário usado nas sessões do hub |
| `PI_MOBILE_MANAGED` | — | Definida pelo hub nos `pi --mode rpc` filhos; a extensão não se anexa neles |
| `PI_MOBILE_EXTRA_EXTENSION` | — | Carrega extensões extras nas sessões do hub (usado nos testes) |

### Protocolo (resumo)

- **Extensão ↔ hub** (`/ext`): `attach` (sessão + transcript, incluindo blocos `image`), `event` (eventos normalizados do pi, com `message.content` completo), `state` (patch de metadados/status), `cmd_result`; recebe `cmd` e `dialog_response` (encaminhado para sessões de extensão).
- **Hub ↔ `pi --mode rpc`** (stdio JSONL): comandos `get_state`, `get_messages`, `prompt` (com `streamingBehavior` e `images: ImageContent[]`), `abort`, `compact`, `extension_ui_response`; eventos `message_*`, `tool_execution_*`, `agent_*`, `session_info_changed`, `thinking_level_changed`, `compaction_end`, `extension_ui_request` (diálogos/notify) — normalizados para o mesmo formato dos eventos da extensão.
- **App ↔ hub** (`/ws?token=...`): hub → app `hello` (inclui `notificationCursor`), `sessions`, `session` (snapshot), `session_state`, `event`, `notification`, `notifications` (resposta de `notifications_since`), `session_removed`, `cmd_result`, `create_result`, `projects`, `dialog_result`; app → hub `subscribe`, `cmd {prompt {text, images?}|abort|compact|...}`, `create_session {cwd, name?}`, `close_session`, `list_projects`, `dialog_response`, `notifications_since {after}`, `ping`. Imagens no protocolo usam `{type:"image", data: base64, mimeType}` (PNG/JPEG/WebP/GIF), com limite de 8 imagens por comando no hub (o app envia até 4) e frames WebSocket de até 32 MB.
- **Fila de notificações HTTP** (usada pelo serviço Android): `GET /notifications?token=...&after=<seq>` devolve `{ok, cursor, activeSessions, notifications}`; `baseline=1` devolve só o cursor atual sem replay. Cada notificação tem `{id, seq, sessionId, sessionName, title, body, kind, at}`; o hub guarda as últimas 200. `agent_settled` (execução concluída, não abortada) gera uma notificação com a prévia da última resposta ou o erro.

## Estrutura

```
pi-mobile-app/
├── extension/         extensão do pi (jiti/TS, sem build)
│   ├── index.ts
│   └── package.json   manifest de pacote pi
├── hub/
│   └── hub.mjs        HTTP + WebSocket + sessões gerenciadas (zero deps)
├── web/               app React + Vite + TS (PWA)
│   ├── public/        manifest, service worker, ícones
│   └── src/           componentes (ImageBlock, Markdown…), lib (images, links, markdown…)
├── native/            shell Capacitor (Android) + projeto Gradle
├── scripts/           visual-check, e2e-test, browser-managed-test, gen-*, build-apk, install
├── docs/screens/      capturas geradas pelos testes
└── package.json
```

## Limitações conhecidas

- **Diálogos em sessões do terminal**: o pi decide os diálogos dentro do processo TUI e a extensão não consegue interceptá-los; eles continuam no terminal (o app avisa). Use **Nova sessão** pelo celular para ter os diálogos no app.
- **Sessões do hub** vivem enquanto o hub estiver rodando (o hub mata os processos filhos ao encerrar), independentemente do app estar aberto, em segundo plano ou desconectado. Elas são salvas como sessões normais do pi em `~/.pi/agent/sessions`, então dá para retomá-las depois no terminal com `/resume` ou pelo app em **Sessões salvas**.
- **Lista de sessões salvas** lê o armazenamento do pi (`~/.pi/agent/sessions`, ou `PI_CODING_AGENT_SESSION_DIR` quando definido; suporta layout por pasta e flat). Sessões com 0 mensagens não aparecem; sessões de outras pastas aparecem agrupadas na tela inicial e podem ser abertas pela lista.
- **`@` arquivos** usa o índice do projeto (até ~5000 arquivos, ignorando `node_modules`, `dist`, `build`, etc. e `.gitignore` em repositórios git). O texto inserido é `@caminho/relativo` literal, como no editor do pi (o modelo lê o arquivo com as ferramentas).
- **Imagens nos prompts**: o app aceita até 4 imagens por mensagem nos formatos PNG, JPEG, WebP e GIF (até 20 MB cada na origem). Imagens pequenas são enviadas como estão; as demais são redimensionadas (máx. 1600 px) e recomprimidas no celular para caber no WebSocket. Você precisa de um modelo com entrada de imagem configurado no pi para o modelo enxergar o conteúdo (o pi avisa quando o modelo não suporta). Links em markdown abrem no navegador externo; o app nunca navega o WebView para fora da conversa.
- **Notificações em segundo plano no Android**: o app pede permissão de notificação (Android 13+); se negada, o serviço continua mas o sistema não mostra os avisos. Enquanto o app está em segundo plano o serviço em primeiro plano mostra uma notificação persistente “Pi Mobile — Acompanhando suas sessões em segundo plano”; no Android 15, serviços `dataSync` têm limite de tempo em segundo plano e o sistema pode encerrá-lo (as sessões no hub continuam rodando de qualquer forma; ao reabrir o app o transcript e as notificações pendentes são sincronizados). Se o app for forçado a parar/swipe kill, o serviço morre; otimizações de bateria do fabricante também podem atrasar o polling. No PWA, notificações com a aba oculta dependem da permissão do navegador e de a aba continuar viva; ao reconectar as notificações perdidas aparecem como toasts.
- **APK debug**: assinado com a chave de debug, para sideload; publicar em loja exigiria keystore de release e um build `assembleRelease`/AAB.
- **Sem HTTPS embutido**: use na LAN ou via VPN. (Para PWA instalável completa fora de `localhost`, um proxy HTTPS na frente do hub resolve.)
