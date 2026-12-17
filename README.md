# Pi Mobile

Seu **pi** local, no seu bolso. Uma extensão do pi + um app (PWA instalável e APK Android) que conversa com suas sessões do pi pela rede local (Wi‑Fi), sem nuvem.

<p align="center">
  <img src="docs/screens/03-chat.png" width="240" alt="Chat do Pi Mobile" />
  <img src="docs/screens/02-sessions.png" width="240" alt="Sessões ativas + Nova sessão" />
  <img src="docs/screens/10-dialog.png" width="240" alt="Diálogo respondido pelo celular" />
  <img src="docs/screens/11-new-session.png" width="240" alt="Nova sessão pelo celular" />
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
- **Chat ao vivo**: streaming token a token, bloco de **raciocínio** recolhível, markdown completo (títulos, listas, tabelas, blocos de código com *Copiar*, código inline), imagens.
- **Ferramentas**: cada chamada vira um cartão expansível com ícone, argumentos, saída ao vivo, status (executando / ok / erro) e duração; `bash` mostra a última linha da saída enquanto roda.
- **Controle**: enviar mensagem, *steer* durante execução, interromper (abort), compactar contexto.
- **Nova sessão pelo celular**: escolha um projeto recente (vindos dos seus transcripts) ou digite a pasta, nomeie e comece; o hub sobe o pi em modo RPC. Sessões do hub mostram **Encerrar sessão** no menu lateral.
- **Diálogos no celular** (sessões do hub): `confirm` vira Cancelar/Confirmar; `select` vira lista de opções; `input` e `editor` viram campo de texto com contagem regressiva quando o pi tem timeout; notificações viram toasts.
- **Múltiplas sessões**: menu lateral para alternar entre sessões ou voltar à lista; a última sessão aberta é lembrada.
- **Reconexão automática**: se o Wi‑Fi cair, o hub reiniciar ou você trocar de rede, o app reconecta e re-sincroniza o transcript; a extensão re-sobe o hub sozinha se ele morrer.
- **Aviso de UI bloqueante**: em sessões do terminal, quando o pi pede algo via `ctx.ui.*`, o app mostra “O pi precisa de você no terminal” com o tipo e título do pedido.

## Segurança

- O hub escuta em `0.0.0.0:8787` (ajustável com `PI_MOBILE_PORT`). O app e o WebSocket do celular exigem **token de 32 hex** ou o **código de pareamento** de 6 caracteres; conexões sem credencial válida são recusadas.
- O estado fica em `~/.pi/agent/mobile-bridge/` (`token`, `state.json`, `hub.log`), com permissão `0600`. O token é estável entre reinícios do hub.
- Conexões de extensão em `/ext` são aceitas de `localhost`; o app só entra com token/código.
- Cada sessão do hub só aceita `create_session`/`close_session`/diálogos com o token da conexão autenticada; o hub só sobe `pi` em pastas existentes escolhidas por quem já está autenticado.
- Nada sai da rede local — sem telemetria, sem nuvem. Use apenas em redes confiáveis (ou atrás de VPN).

## Desenvolvimento

```bash
npm run build          # compila web/dist
npm run hub            # roda o hub manualmente (porta 8787)
npm run dev:web        # Vite dev server (proxy /ws e /health → 8787)
npm run apk            # build do APK Android (Capacitor + Gradle)

npm run test:visual    # 21 checks + screenshots determinísticos em docs/screens/
npm run test:e2e       # pi real em modo RPC + modelo real: 32 checks
npm run test:browser   # UI real no Chrome móvel com pi real: 9 checks
npm run test:native    # origem nativa (Capacitor http://localhost) + CORS do /health: 3 checks
```

- `scripts/visual-check.mjs`: sobe um hub isolado (porta 8799, estado em `.tmp/`), simula três sessões do pi (incluindo uma aguardando confirmação), abre o Chrome em viewport móvel (412×915 @2x) e valida pareamento, lista, chat, drawer, streaming, ferramenta rodando, expansão de ferramenta, streaming de texto, **abort**, **diálogo respondido**, e a folha de **nova sessão** com projetos reais. Gera as capturas em `docs/screens/`.
- `scripts/e2e-test.mjs`: sobe o **pi de verdade** (`pi --mode rpc --no-session -e extension/index.ts`), verifica auto-start do hub, attach da sessão do terminal, prompt real com streaming, snapshot do transcript, recusa de código errado, **recuperação após matar o hub** (extensão re-spawna e re-anexa), **criação de sessão gerenciada** pelo protocolo do app, prompt real na sessão gerenciada, **diálogos reais (`/asktest`: confirm → select → input) respondidos pelo protocolo** e **encerramento da sessão gerenciada**.
- `scripts/native-origin-test.mjs`: simula a origem do WebView do Capacitor (`http://localhost`, `isNativePlatform()=true`) contra o hub em outra origem; valida o campo de endereço vazio, o pareamento cross-origin (CORS no `/health` + WebSocket) e a ausência de erros de console.
- `scripts/browser-managed-test.mjs`: navegador real (mobile Chrome) contra pi real: cria uma sessão pela folha “Nova sessão”, conversa com o modelo real, responde os diálogos reais pelo UI (confirmar → escolher → digitar) e vê o toast da extensão, e encerra a sessão pelo drawer.
- `scripts/gen-icons.mjs` / `scripts/gen-android-icons.mjs`: ícones PWA e Android a partir do SVG da marca (Chrome headless).
- `scripts/install-extension.mjs [--remove]`: adiciona/remove a extensão em `~/.pi/agent/settings.json` (com backup).
- `scripts/build-apk.sh`: build completo do APK.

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

- **Extensão ↔ hub** (`/ext`): `attach` (sessão + transcript), `event` (eventos normalizados do pi), `state` (patch de metadados/status), `cmd_result`; recebe `cmd` e `dialog_response` (encaminhado para sessões de extensão).
- **Hub ↔ `pi --mode rpc`** (stdio JSONL): comandos `get_state`, `get_messages`, `prompt` (com `streamingBehavior`), `abort`, `compact`, `extension_ui_response`; eventos `message_*`, `tool_execution_*`, `agent_*`, `session_info_changed`, `thinking_level_changed`, `compaction_end`, `extension_ui_request` (diálogos/notify) — normalizados para o mesmo formato dos eventos da extensão.
- **App ↔ hub** (`/ws?token=...`): hub → app `hello`, `sessions`, `session` (snapshot), `session_state`, `event`, `session_removed`, `cmd_result`, `create_result`, `projects`, `dialog_result`; app → hub `subscribe`, `cmd {prompt|abort|compact}`, `create_session {cwd, name?}`, `close_session`, `list_projects`, `dialog_response`, `ping`.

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
│   └── src/
├── native/            shell Capacitor (Android) + projeto Gradle
├── scripts/           visual-check, e2e-test, browser-managed-test, gen-*, build-apk, install
├── docs/screens/      capturas geradas pelos testes
└── package.json
```

## Limitações conhecidas

- **Diálogos em sessões do terminal**: o pi decide os diálogos dentro do processo TUI e a extensão não consegue interceptá-los; eles continuam no terminal (o app avisa). Use **Nova sessão** pelo celular para ter os diálogos no app.
- **Sessões do hub** vivem enquanto o hub estiver rodando (o hub mata os processos filhos ao encerrar). Elas são salvas como sessões normais do pi em `~/.pi/agent/sessions`, então dá para retomá-las depois no terminal com `/resume`.
- **APK debug**: assinado com a chave de debug, para sideload; publicar em loja exigiria keystore de release e um build `assembleRelease`/AAB.
- **Sem HTTPS embutido**: use na LAN ou via VPN. (Para PWA instalável completa fora de `localhost`, um proxy HTTPS na frente do hub resolve.)
