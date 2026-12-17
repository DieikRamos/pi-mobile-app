<p align="center">
  <img src="web/public/icons/icon.svg" width="104" alt="Pi Mobile" />
</p>

<h1 align="center">Pi Mobile</h1>

<p align="center">
  <strong>Seu agente <code>pi</code> local no seu bolso — pela rede local, sem nuvem.</strong>
</p>

<p align="center">
  <a href="https://github.com/DieikRamos/pi-mobile-app"><img src="https://img.shields.io/badge/repo-DieikRamos%2Fpi--mobile--app-8b7cf6?logo=github" alt="Repositório" /></a>
  <img src="https://img.shields.io/badge/version-0.5.0-8b7cf6" alt="Versão 0.5.0" />
  <img src="https://img.shields.io/badge/license-MIT-green" alt="Licença MIT" />
  <img src="https://img.shields.io/badge/Node.js-%E2%89%A5%2022-339933?logo=node.js&logoColor=white" alt="Node.js 22+" />
  <img src="https://img.shields.io/badge/Android-APK%20%2B%20Capacitor%207-3ddc84?logo=android&logoColor=white" alt="Android" />
  <img src="https://img.shields.io/badge/PWA-React%2019%20%2B%20Vite%206-646cff?logo=vite&logoColor=white" alt="PWA" />
</p>

<p align="center">
  <strong>Português</strong> · <a href="README.en.md">English</a>
</p>

---

**Pi Mobile** transforma o seu [`pi`](https://pi.dev) local em um agente de programação acessível pelo celular. Uma extensão do `pi` conecta as suas sessões a um **hub** leve escrito em Node.js puro (zero dependências), que serve uma **PWA instalável** e um **app Android** (Capacitor 7). Tudo conversa pela sua rede local — Wi‑Fi ou VPN — sem nuvem, sem telemetria e sem tráfego saindo de casa.

Você acompanha respostas em streaming, vê raciocínio e ferramentas ao vivo, responde diálogos do `pi` pelo celular, anexa imagens, abre links externos, retoma sessões salvas, usa comandos `/` e `@arquivos` como no editor do `pi`, e recebe uma notificação quando uma sessão termina — mesmo com o app em segundo plano.

> Projeto pessoal e não oficial. O `pi` é um projeto da Earendil Works; o visual do Pi Mobile foi inspirado em apps como Paseo e Rex.

## Sumário

- [Capturas de tela](#capturas-de-tela)
  - [App Android / PWA mobile](#app-android--pwa-mobile)
  - [Versão web (PWA)](#versão-web-pwa)
- [Principais recursos](#principais-recursos)
- [Arquitetura](#arquitetura)
- [Requisitos](#requisitos)
- [Instalação](#instalação)
- [Usando no celular](#usando-no-celular)
- [Versão web / PWA](#versão-web--pwa)
- [App Android (APK)](#app-android-apk)
- [Notificações e segundo plano](#notificações-e-segundo-plano)
- [Segurança](#segurança)
- [Configuração e variáveis de ambiente](#configuração-e-variáveis-de-ambiente)
- [Protocolo](#protocolo)
- [Desenvolvimento e testes](#desenvolvimento-e-testes)
- [Estrutura do repositório](#estrutura-do-repositório)
- [Solução de problemas](#solução-de-problemas)
- [Limitações conhecidas](#limitações-conhecidas)
- [Roadmap](#roadmap)
- [Contribuindo](#contribuindo)
- [Changelog](#changelog)
- [Licença](#licença)

## Capturas de tela

Todas as imagens abaixo são geradas pelos próprios testes do repositório (`npm run test:visual` e `npm run test:browser`) e ficam em [`docs/screens/`](docs/screens/). A interface é a mesma na PWA e no APK; a versão web se adapta a telas grandes.

### App Android / PWA mobile

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/screens/02-sessions.png" width="260" alt="Sessões ativas e sessões salvas por pasta" /><br/><sub><strong>Sessões</strong> — ativas, salvas por pasta e nova sessão</sub></td>
    <td align="center" width="33%"><img src="docs/screens/29-real-image-reply.png" width="260" alt="Prompt com imagem anexada e resposta do modelo" /><br/><sub><strong>Imagens e notificações</strong> — anexo real, resposta e toast de conclusão</sub></td>
    <td align="center" width="33%"><img src="docs/screens/03-chat.png" width="260" alt="Chat com markdown, código e imagens" /><br/><sub><strong>Chat ao vivo</strong> — markdown, código, links e imagens</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screens/16-slash-commands.png" width="260" alt="Paleta de comandos barra" /><br/><sub><strong>Comandos <code>/</code></strong> — comandos do pi + atalhos do app</sub></td>
    <td align="center"><img src="docs/screens/17-at-files.png" width="260" alt="Autocomplete de arquivos com arroba" /><br/><sub><strong><code>@arquivos</code></strong> — busca fuzzy na pasta da sessão</sub></td>
    <td align="center"><img src="docs/screens/20-saved-sessions.png" width="260" alt="Sessões salvas agrupadas por pasta" /><br/><sub><strong>Sessões salvas</strong> — retome qualquer sessão do pi</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screens/10-dialog.png" width="260" alt="Diálogo de extensão respondido pelo celular" /><br/><sub><strong>Diálogos</strong> — confirmar, escolher, digitar e editar</sub></td>
    <td align="center"><img src="docs/screens/27-image-lightbox.png" width="260" alt="Imagem ampliada em lightbox" /><br/><sub><strong>Lightbox</strong> — toque para ampliar qualquer imagem</sub></td>
    <td align="center"><img src="docs/screens/30-real-custom-image-link.png" width="260" alt="Mensagem de extensão com imagem e link" /><br/><sub><strong>Extensões</strong> — mensagens customizadas com imagem e link</sub></td>
  </tr>
</table>

<details>
<summary><strong>Ver mais capturas do app</strong> (pareamento, streaming, ferramentas, nova sessão, comandos, anexos e lightbox)</summary>
<br/>
<table>
  <tr>
    <td align="center" width="25%"><img src="docs/screens/01-pairing.png" width="200" alt="Tela de pareamento" /><br/><sub>Pareamento</sub></td>
    <td align="center" width="25%"><img src="docs/screens/06-chat-complete.png" width="200" alt="Resposta completa com toast" /><br/><sub>Resposta + toast</sub></td>
    <td align="center" width="25%"><img src="docs/screens/07-tool-expanded.png" width="200" alt="Ferramenta expandida" /><br/><sub>Ferramenta expandida</sub></td>
    <td align="center" width="25%"><img src="docs/screens/11-new-session.png" width="200" alt="Nova sessão" /><br/><sub>Nova sessão</sub></td>
  </tr>
  <tr>
    <td align="center" width="25%"><img src="docs/screens/18-resume-sheet.png" width="200" alt="Sessões salvas no comando resume" /><br/><sub><code>/resume</code></sub></td>
    <td align="center" width="25%"><img src="docs/screens/19-model-picker.png" width="200" alt="Seletor de modelos" /><br/><sub><code>/model</code></sub></td>
    <td align="center" width="25%"><img src="docs/screens/25-links-images.png" width="200" alt="Links e imagens" /><br/><sub>Links e imagens</sub></td>
    <td align="center" width="25%"><img src="docs/screens/28-real-image-attachment.png" width="200" alt="Imagem anexada no composer" /><br/><sub>Anexo no composer</sub></td>
  </tr>
</table>
</details>

### Versão web (PWA)

A mesma aplicação React é servida pelo hub em `http://<ip-do-computador>:8787` e pode ser instalada como PWA. Em telas grandes o layout mantém a coluna de conversa centralizada e confortável.

<table>
  <tr>
    <td align="center" width="50%"><img src="docs/screens/32-web-sessions.png" width="520" alt="Versão web — tela de sessões no desktop" /><br/><sub><strong>Web/PWA — sessões</strong> no desktop</sub></td>
    <td align="center" width="50%"><img src="docs/screens/31-web-chat.png" width="520" alt="Versão web — chat no desktop" /><br/><sub><strong>Web/PWA — chat</strong> no desktop</sub></td>
  </tr>
</table>

## Principais recursos

### Sessões e chat
- **Dois tipos de sessão** no mesmo app:
  - **Sessões do terminal** — você roda `pi` normalmente; a extensão conecta a sessão ao hub e transmite eventos ao vivo.
  - **Sessões do hub** — criadas pelo celular em **Nova sessão**; o hub inicia um `pi --mode rpc` na pasta escolhida e fala RPC diretamente com ele.
- **Streaming token a token**, bloco de raciocínio recolhível, markdown completo (títulos, listas, tabelas, código com *Copiar*, código inline), erros e avisos.
- **Ferramentas** em cartões expansíveis com ícone, argumentos, saída ao vivo, status, duração e imagens retornadas (ex.: `read` de um PNG).
- **Controle total**: enviar mensagem, *steer* durante a execução, interromper (abort), compactar contexto e encerrar sessões do hub.
- **Múltiplas sessões**: menu lateral para alternar, lembra a última sessão aberta e reconecta sozinho após queda de Wi‑Fi ou reinício do hub.

### Comandos, arquivos e sessões salvas
- **Paleta `/`**: comandos da sua sessão do `pi` (extensões, skills, prompt templates) + atalhos do app:
  | Comando | Ação |
  | --- | --- |
  | `/new [nome]` | Inicia uma nova sessão na pasta atual |
  | `/resume` | Abre a lista de sessões salvas da pasta |
  | `/model` | Abre o seletor de modelos configurados |
  | `/thinking [nível]` | Ajusta o nível de raciocínio |
  | `/compact [instruções]` | Compacta o contexto |
  | `/name <nome>` | Renomeia a sessão |
  | `/abort` (ou `/stop`) | Interrompe a execução atual |
- **`@arquivos`**: autocomplete fuzzy dos arquivos da pasta da sessão, respeitando `.gitignore` (`git ls-files` com fallback para varredura), inserindo `@caminho/relativo`.
- **Sessões salvas**: tela inicial agrupa o histórico do `pi` por pasta; tocar em uma sessão salva sobe `pi --mode rpc --session <arquivo>` e carrega o transcript completo.
- **Nova sessão pelo celular** com projetos recentes (extraídos dos transcripts) ou caminho livre.

### Imagens, links e mídia
- **Anexar imagens nos prompts**: botão no composer (galeria/câmera), colar do clipboard ou arrastar/soltar; até **4 imagens** por mensagem nos formatos **PNG, JPEG, WebP e GIF**; prévias com remover; imagens pequenas vão intactas e as grandes são redimensionadas (até 1600 px) e comprimidas no aparelho.
- **Imagens aparecem como no pi**: anexos do usuário, imagens em resultados de ferramentas e imagens em mensagens customizadas de extensões são exibidas inline; tocar abre um **lightbox** em tela cheia.
- **Links funcionam de verdade**: links em markdown, blocos de raciocínio, saídas de ferramentas e mensagens do usuário são clicáveis. No APK um plugin nativo abre o navegador do sistema via `Intent.ACTION_VIEW`; na PWA abre uma nova aba. O app nunca navega o WebView para fora da conversa.
- **Diálogos de extensões**: nas sessões do hub, `confirm`, `select`, `input` e `editor` viram controles nativos no app; `notify` vira toast.

### Segundo plano e notificações
- **As sessões rodam no computador**, não no celular: minimizar o app, trocar de app, apagar a tela ou perder a conexão não interrompe o `pi`. Ao voltar, o app reconecta e re-sincroniza o transcript.
- **Notificação quando a sessão termina**: o hub enfileira título + prévia da resposta/erro e transmite para os apps conectados.
  - App aberto: toast na hora.
  - Android em segundo plano: um serviço em primeiro plano (`BackgroundWatchService`, tipo `dataSync`) consulta a fila a cada 3 s e publica uma **notificação do sistema** no canal “Sessões do pi”, com cursor compartilhado para evitar duplicatas.
  - PWA: toast; com a aba oculta e permissão, `Notification` do navegador.
  - Ao reconectar, notificações perdidas são recuperadas via `notifications_since`.

### Visual
- Tema escuro nativo, acento violeta, tipografia Inter + JetBrains Mono, cartões, avatares, minimapa de status, name plates e animações sutis.
- **PWA instalável** com service worker e ícones; **APK Android** com ícones e splash próprios, notificações e link nativo.

## Arquitetura

```mermaid
flowchart LR
  Phone["📱 Celular<br/>PWA ou APK Capacitor"] <-->|"WS /ws + token/código<br/>LAN"| Hub["Hub Node.js<br/>zero dependências :8787"]
  Hub <-->|"WS /ext<br/>loopback"| Ext["Extensão pi<br/>extension/index.ts"]
  Ext --> Terminal["pi no terminal<br/>(TUI)"]
  Hub <-->|"JSONL RPC<br/>stdio"| RPC["pi --mode rpc<br/>(sessões do hub)"]
  Hub -->|"HTTP"| Web["web/dist<br/>PWA"]
  Hub -->|"GET /pi-mobile.apk"| APK["APK Android"]
  Svc["BackgroundWatchService<br/>(APK em segundo plano)"] -->|"GET /notifications<br/>a cada 3 s"| Hub
```

O hub (`hub/hub.mjs`) é Node puro, sem dependências de produção: HTTP + WebSocket (RFC 6455) implementados à mão, serve o app compilado, mantém a lista de sessões e o transcript de cada uma para quem entra no meio do caminho, além da fila de notificações.

| Componente | Papel |
| --- | --- |
| `extension/` | Extensão do `pi` (TypeScript, carregada direto pelo `pi`). Conecta sessões do terminal ao hub, envia eventos/estado e executa comandos do celular. |
| `hub/hub.mjs` | Servidor HTTP/WebSocket na porta `8787`, relay de eventos, sessões gerenciadas (`pi --mode rpc`), busca de arquivos, sessões salvas e fila de notificações. |
| `web/` | App React 19 + Vite + TypeScript (PWA): pareamento, sessões, chat, ferramentas, composer, paletas, notificações. |
| `native/` | Shell Capacitor 7 Android: WebView do app + plugins nativos (`PiBackgroundPlugin`) e serviço em segundo plano (`BackgroundWatchService`). |
| `scripts/` | Testes (`visual-check`, `e2e-test`, `browser-managed-test`, `native-origin-test`), geração de ícones, instalação da extensão e build do APK. |
| `docs/screens/` | Capturas determinísticas geradas pelos testes e usadas neste README. |

## Requisitos

| Uso | Requisitos |
| --- | --- |
| Rodar o hub + extensão + PWA | Node.js **22+**, `pi` instalado (`pi --version`), celular e computador na mesma rede local (ou VPN, ex.: Tailscale) |
| Compilar o app web | Node.js 22+, npm |
| Compilar o APK Android | Android SDK (platform 35), JDK 21 (`JAVA_HOME` ou `~/.local/share/jdk21`), Gradle via wrapper incluído |
| Testes | Google Chrome/Chromium (para Playwright), `pi` autenticado com um modelo (testes e2e/browser usam o modelo real) |

## Instalação

```bash
# 1. Clone
git clone https://github.com/DieikRamos/pi-mobile-app.git
cd pi-mobile-app

# 2. Dependências do app web e dos testes
npm install
npm --prefix web install

# 3. Compile a PWA (web/dist)
npm run build

# 4. Instale a extensão no seu pi (~/.pi/agent/settings.json)
node scripts/install-extension.mjs
```

Agora use o `pi` normalmente em qualquer projeto:

```bash
cd ~/code-projects/meu-projeto
pi
```

Dentro do `pi`, rode:

```text
/mobile
```

O terminal mostra os endereços e o código de pareamento, por exemplo:

```text
📱 Pi Mobile — abra no celular conectado à mesma rede Wi-Fi:
http://192.168.0.10:8787/#pair=ABC123

Código de pareamento: ABC123
```

O hub sobe sozinho na primeira vez (e a extensão o re-sobe se ele morrer). Para rodar o hub manualmente: `npm run hub`.

### Instalação rápida da extensão

O script `scripts/install-extension.mjs` apenas adiciona o diretório da extensão ao array `extensions` de `~/.pi/agent/settings.json`, fazendo backup do arquivo antes. Para remover: `node scripts/install-extension.mjs --remove`.

## Usando no celular

1. Conecte o celular na mesma rede Wi‑Fi do computador.
2. Abra `http://<ip-do-computador>:8787/#pair=SEUCODIGO` — o pareamento é automático; ou abra `http://<ip-do-computador>:8787`, digite o endereço e o código no app.
3. Escolha uma sessão ativa ou uma sessão salva, ou crie uma **Nova sessão** escolhendo a pasta e um nome.
4. Converse: mensagens novas vão como *steer* se o `pi` estiver trabalhando; o botão ■ interrompe.
5. Se o `pi` pedir uma aprovação em uma sessão do hub, o diálogo aparece como painel no app. Em sessões do terminal, os diálogos continuam no terminal e o app avisa “O pi precisa de você no terminal”.

### Dicas de uso
- Digite `/` para ver os comandos disponíveis e `@` para buscar arquivos da pasta do projeto.
- Anexe imagens pelo botão de imagem (galeria/câmera), colando ou arrastando; o modelo precisa aceitar imagens (`input: ["text","image"]`) para enxergá-las.
- Toque em qualquer imagem para ampliar; `Esc` ou toque fora fecha.
- Use o menu lateral (☰) para alternar entre sessões, criar uma nova ou ver todas as sessões.
- A tela inicial mostra **Sessões ativas** e **Sessões salvas** agrupadas por pasta; sessões sem mensagens não aparecem.

## Versão web / PWA

A versão web é o mesmo app React servido pelo hub a partir de `web/dist`.

```bash
npm run build        # compila web/dist (tsc + Vite)
npm run hub          # sobe hub em 0.0.0.0:8787
npm run dev:web      # Vite dev server em :5173 (proxy /ws e /health → :8787)
```

- **Instalar como PWA**: no Chrome Android, menu ⋮ → *Instalar app* / *Adicionar à tela de início*; no iOS Safari, Compartilhar → *Adicionar à Tela de Início*.
- **Offline shell**: o service worker (`web/public/sw.js`) guarda o shell para carregar a interface mesmo sem rede; as sessões precisam do hub acessível na LAN.
- **Telas grandes**: a interface mantém a conversa em uma coluna centralizada (`max-width: 680px`) com o restante do layout escuro.
- **Atualizações**: o hub serve `web/dist`; após `npm run build`, recarregue a PWA (o service worker atualiza o cache).
- **API do app web**: todo o código fica em `web/src`; detalhes de build, scripts e estrutura em [`web/README.md`](web/README.md).

## App Android (APK)

O shell nativo em `native/` empacota o mesmo app React com Capacitor 7 e adiciona recursos exclusivos do Android: abertura nativa de links, serviço em segundo plano e notificações do sistema.

```bash
npm run apk
# gera ícones Android, compila web, cap sync, gradlew assembleDebug
# saída: dist/pi-mobile-debug.apk
```

Requisitos para recompilar:
- Android SDK com platform 35 (`ANDROID_HOME` ou `~/Android/Sdk`);
- JDK 21 (`JAVA_HOME` ou `~/.local/share/jdk21`);
- Gradle wrapper incluído em `native/android/gradlew`.

Instalação no celular:
- Com o hub rodando, abra `http://<ip-do-computador>:8787/pi-mobile.apk` no navegador do celular (ou toque em *Baixar app Android (APK)* na tela de pareamento);
- ou instale o arquivo diretamente: `adb install -r dist/pi-mobile-debug.apk` (habilitando “instalar de fontes desconhecidas” no aparelho).

No app nativo, a tela de pareamento pede o endereço do computador (`http://<ip-da-lan>:8787`) e o código mostrados por `/mobile` no `pi`. O APK é um build **debug** assinado com a chave de debug, destinado a sideload; publicar em loja exigiria keystore de release e um build `assembleRelease`/AAB.

### Recursos exclusivos do APK
- **Links**: plugin `PiBackgroundPlugin.openUrl` abre `http(s)/mailto/tel` com `Intent.ACTION_VIEW` no navegador do sistema (Capacitor Browser como reserva).
- **Notificações em segundo plano**: `BackgroundWatchService` (serviço em primeiro plano `dataSync`) + permissão `POST_NOTIFICATIONS` (Android 13+) + canais “Sessões do pi” e “Pi Mobile em segundo plano”.
- **Permissão de notificação**: pedida automaticamente ao conectar; se negada, o sistema não exibe os avisos (o app continua funcionando e sincroniza ao reabrir).

## Notificações e segundo plano

### Onde as sessões rodam
- **Sessões do hub** rodam como processos `pi --mode rpc` filhos do hub; continuam rodando enquanto o hub estiver vivo, mesmo sem nenhum app conectado (o e2e desconecta o app, espera a resposta e reconecta).
- **Sessões do terminal** pertencem ao processo `pi` do computador; o hub só retransmite eventos. Elas também continuam independentemente do celular.
- Ao voltar ao app, o WS reconecta, re-subscreve a sessão e recebe o snapshot atualizado do transcript.

### Como a notificação de conclusão nasce
1. Quando uma execução termina (`agent_settled` não abortado), o hub gera uma notificação com `seq` monotônico, `sessionId`, `sessionName`, `title` (`Sessão "nome" terminou` ou `... terminou com erro`), `body` (prévia da última resposta ou erro), `kind` (`finished`/`error`) e `at`.
2. O hub guarda as últimas 200 notificações e transmite `{type:"notification", notification}` para todos os apps conectados.
3. No app aberto, isso vira um toast; com a aba oculta na PWA e permissão concedida, vira `Notification` do navegador.
4. O hub também expõe `GET /notifications?token=...&after=<seq>` (e `baseline=1`) para o serviço Android.
5. O `BackgroundWatchService` do APK entra em primeiro plano quando o app vai para segundo plano, consulta a fila a cada 3 s, publica a notificação do sistema e avança um cursor em `SharedPreferences` compartilhado com o JS (evitando avisos duplicados). Ao voltar ao app, o serviço para e o WS reconecta; `notifications_since` recupera o que faltou.
6. O app envia `notifications_since {after}` ao reconectar (usando `notificationCursor` do `hello` para inicializar em uma instalação nova) e recebe `{type:"notifications", cursor, notifications}`.

## Segurança

- O hub escuta em `0.0.0.0:8787` (ajustável com `PI_MOBILE_PORT`). O app e o WebSocket do celular exigem **token de 32 hex** ou o **código de pareamento** de 6 caracteres; conexões sem credencial válida são recusadas.
- O estado fica em `~/.pi/agent/mobile-bridge/` (`token`, `state.json`, `hub.log`), com permissão `0600`; o token é estável entre reinícios do hub.
- Conexões de extensão em `/ext` são aceitas de loopback; o app só entra com token/código.
- Cada sessão do hub só aceita `create_session` / `close_session` / diálogos com o token da conexão autenticada; o hub só sobe `pi` em pastas existentes escolhidas por quem já está autenticado.
- `GET /notifications` também exige token/código; o serviço em segundo plano do APK guarda endereço e token no armazenamento privado do app (`SharedPreferences`) apenas para consultar essa fila.
- Nada sai da rede local — sem telemetria, sem nuvem. Use em redes confiáveis ou atrás de VPN.
- Para reportar vulnerabilidades, veja [`SECURITY.md`](SECURITY.md).

## Configuração e variáveis de ambiente

| Variável | Padrão | Função |
| --- | --- | --- |
| `PI_MOBILE_PORT` | `8787` | Porta do hub |
| `PI_MOBILE_HOST` | `0.0.0.0` | Interface de escuta do hub |
| `PI_MOBILE_STATE_DIR` | `~/.pi/agent/mobile-bridge` | Diretório de estado (token, `state.json`, log) |
| `PI_MOBILE_HUB_PATH` | `<repo>/hub/hub.mjs` | Caminho do hub usado pela extensão |
| `PI_MOBILE_PI_BIN` | wrapper do pi / `pi` no PATH | Binário usado nas sessões gerenciadas |
| `PI_MOBILE_MANAGED` | — | Definida pelo hub nos filhos `pi --mode rpc`; a extensão não se anexa a eles |
| `PI_MOBILE_EXTRA_EXTENSION` | — | Carrega extensões extras nas sessões do hub (usado nos testes) |
| `PI_CODING_AGENT_SESSION_DIR` | `~/.pi/agent/sessions` | Diretório de sessões salvas lido pelo hub (suporta layout por pasta e flat) |
| `PI_SETTINGS_FILE` | `~/.pi/agent/settings.json` | Arquivo alterado por `scripts/install-extension.mjs` |
| `CHROME_PATH` | `/usr/bin/google-chrome` | Navegador usado pelos testes Playwright |

## Protocolo

### Extensão ↔ hub (`/ext`)
- Extensão → hub: `attach` (sessão + transcript, incluindo blocos `image`), `event` (eventos normalizados do `pi` com `message.content` completo), `state` (patch de metadados/status), `cmd_result`.
- Hub → extensão: `cmd` (inclusive `prompt`, `list_commands`, `list_models`, `set_model`, `set_name`, `set_thinking_level`, `compact`, `list_files`), `dialog_response`.

### Hub ↔ `pi --mode rpc` (stdio JSONL)
- Comandos: `get_state`, `get_messages`, `get_commands`, `get_available_models`, `set_model`, `set_session_name`, `set_thinking_level`, `prompt` (com `streamingBehavior` e `images: ImageContent[]`), `abort`, `compact`, `extension_ui_response`.
- Eventos: `message_*`, `tool_execution_*`, `agent_*`, `session_info_changed`, `thinking_level_changed`, `compaction_end`, `extension_ui_request` (diálogos/notify) — normalizados para o mesmo formato dos eventos da extensão.

### App ↔ hub (`/ws?token=...`)
- Hub → app: `hello` (com `notificationCursor`), `sessions`, `session` (snapshot), `session_state`, `event`, `notification`, `notifications`, `session_removed`, `cmd_result`, `create_result`, `projects`, `dialog_result`.
- App → hub: `subscribe`, `cmd` (`prompt {text, images?}`, `abort`, `compact`, ...), `create_session {cwd, name?}`, `close_session`, `list_projects`, `list_files`, `list_sessions`, `resume_session`, `dialog_response`, `notifications_since`, `ping`.
- Imagens no protocolo usam `{type:"image", data: base64, mimeType}` (PNG/JPEG/WebP/GIF), com limite de 8 imagens por comando no hub (o app envia até 4) e frames WebSocket de até 32 MB.
- HTTP: `GET /health`, `GET /pi-mobile.apk`, `GET /notifications?token=...&after=<seq>&baseline=1`.

## Desenvolvimento e testes

```bash
npm run build          # compila web/dist (tsc + Vite)
npm run hub            # roda o hub manualmente (porta 8787)
npm run dev:web        # Vite dev server (proxy /ws e /health → 8787)
npm run apk            # build do APK Android (Capacitor + Gradle)
npm run icons          # gera ícones PWA a partir do SVG da marca
npm run icons:android  # gera ícones Android a partir do SVG
```

### Suíte de testes

| Script | Checks | O que cobre |
| --- | --- | --- |
| `npm run test:visual` | **37** | Hub isolado + extensão simulada determinística: pareamento, sessões ativas e salvas, chat, streaming, abort, diálogos, nova sessão, `/` comandos, `@` arquivos, `/resume`, `/model`, imagens, links, lightbox, notificações/toast e capturas desktop web. Gera `docs/screens/`. |
| `npm run test:e2e` | **61** | `pi` real em modo RPC + modelo real: auto-start do hub, attach, prompt, imagens pela extensão e pelo RPC gerenciado, recuperação após matar o hub, sessões gerenciadas, diálogos reais, comandos/modelos/thinking/arquivos, sessões salvas, endpoint `/notifications`, sessão continuando sem app conectado e notificação de conclusão. |
| `npm run test:browser` | **23** | Chrome móvel real contra hub + `pi` real: cria sessão, `@`, `/name`, `/model`, anexa imagem real pelo composer, envia prompt ao modelo real e recebe resposta, testa `/resume`, `/imgtest` com imagem + link, toast de conclusão, diálogos reais, fecha sessão. Gera capturas extras. |
| `npm run test:native` | **7** | Origem nativa Capacitor simulada (`http://localhost`) contra hub cross-origin: CORS, pareamento, plugin `PiBackground` (configure, permissão, `openUrl`, `notify` com app oculto, cursor compartilhado). |

Os testes e2e e browser usam o modelo configurado no seu `pi` e uma única chamada curta por etapa; rode-os com o `pi` autenticado. Os testes visam ser determinísticos e rápidos (~poucos minutos no total).

## Estrutura do repositório

```text
pi-mobile-app/
├── extension/
│   ├── index.ts             # extensão do pi (hub auto-start, eventos, comandos)
│   └── package.json         # manifest de pacote pi
├── hub/
│   └── hub.mjs              # HTTP + WebSocket + sessões RPC + busca + notificações
├── web/                     # app React + Vite + TS (PWA)
│   ├── public/              # manifest, service worker, ícones
│   ├── src/
│   │   ├── components/      # Pairing, SessionsScreen, ChatScreen, Composer, ImageBlock...
│   │   ├── lib/             # useBridge, events, images, links, background, markdown...
│   │   └── app.css
│   └── README.md            # documentação da versão web
├── native/                  # shell Capacitor Android
│   ├── capacitor.config.json
│   └── android/app/src/main/
│       ├── java/com/pimobile/app/  # MainActivity, PiBackgroundPlugin, BackgroundWatchService
│       ├── res/             # ícones, splash, drawable da notificação
│       └── AndroidManifest.xml
├── scripts/                 # testes, build do APK, ícones, instalação da extensão
├── docs/screens/            # capturas geradas pelos testes (usadas neste README)
├── README.md                # este arquivo (pt-BR)
├── README.en.md             # English README
├── CHANGELOG.md             # histórico de versões
├── CONTRIBUTING.md          # guia de contribuição e Conventional Commits
├── SECURITY.md              # política de segurança
└── LICENSE                  # MIT
```

## Solução de problemas

| Sintoma | Causa provável / solução |
| --- | --- |
| “Não encontrei o Pi Mobile nesse endereço” no pareamento | Confira o IP e a porta mostrados por `/mobile`; verifique firewall (porta `8787/tcp`) e se o celular está na mesma rede/VPN. Teste `http://<ip>:8787/health` no navegador do celular. |
| App não conecta no APK | Use o APK mais recente; o endereço deve incluir `http://` (ex.: `http://192.168.0.10:8787`). O tráfego HTTP local exige `usesCleartextTraffic` (já habilitado no APK). |
| Links não abrem no APK | Atualize para o APK 0.5.0+ (plugin nativo `openUrl`); verifique se há navegador instalado. Na PWA, permita pop-ups para o site. |
| Imagem anexada não aparece para o modelo | Confirme que o modelo selecionado aceita imagens (`input: ["text","image"]`). O `pi` avisa quando o modelo não suporta; o anexo continua visível no transcript. |
| Nenhuma notificação de conclusão no Android | Conceda a permissão de notificações (Android 13+) nas configurações do app; desative otimizações de bateria para o Pi Mobile; mantenha o app aberto ao menos uma vez após parear (o serviço é configurado ao conectar). Se o app for forçado a parar, o serviço morre — as sessões continuam no hub e sincronizam ao reabrir. |
| Notificações duplicadas ou repetidas | O cursor é compartilhado entre app e serviço; se o hub reiniciar, a fila recomeça e o cursor é reinicializado automaticamente. |
| Porta 8787 em uso | Rode com outra porta: `PI_MOBILE_PORT=9797 node hub/hub.mjs` e `PI_MOBILE_PORT=9797` também no ambiente da extensão/`pi`. |
| PWA com tela antiga após atualizar | Recarregue com cache limpo ou desregistre o service worker; após `npm run build` o hub já serve os arquivos novos. |
| `/mobile` não aparece no `pi` | Rode `node scripts/install-extension.mjs` e reinicie o `pi`; confira o campo `extensions` em `~/.pi/agent/settings.json`. |
| Sessões salvas não listam | Verifique `PI_CODING_AGENT_SESSION_DIR` / `~/.pi/agent/sessions`; sessões sem mensagens não aparecem. |

## Limitações conhecidas

- **Diálogos em sessões do terminal**: o `pi` decide os diálogos dentro do processo TUI; a extensão não consegue interceptá-los. Eles continuam no terminal e o app mostra o aviso. Use **Nova sessão** pelo celular para responder diálogos no app.
- **Sessões do hub** vivem enquanto o hub estiver rodando (o hub encerra os processos filhos ao sair). Elas são salvas como sessões normais do `pi` em `~/.pi/agent/sessions` e podem ser retomadas depois no terminal (`/resume`) ou pelo app em **Sessões salvas**.
- **Sessões salvas**: o hub lê `~/.pi/agent/sessions` (ou `PI_CODING_AGENT_SESSION_DIR`), agrupando por pasta; sessões de outras pastas aparecem na tela inicial e podem ser abertas.
- **`@arquivos`**: índice de até ~5000 arquivos, ignorando `node_modules`, `dist`, `build` etc. e `.gitignore` em repositórios git.
- **Imagens nos prompts**: até 4 imagens por mensagem no app (máx. 20 MB cada na origem), PNG/JPEG/WebP/GIF; imagens grandes são redimensionadas para até 1600 px e recomprimidas no aparelho. O modelo escolhido precisa aceitar entrada de imagem.
- **Notificações em segundo plano no Android**: exigem permissão de notificação; o serviço em primeiro plano mostra a notificação persistente “Pi Mobile — Acompanhando suas sessões em segundo plano”. No Android 15, serviços `dataSync` têm limite de tempo em segundo plano e o sistema pode encerrá-lo (as sessões no hub continuam rodando; ao reabrir o app o transcript e as notificações pendentes são sincronizados). Swipe kill/forçar parada ou otimizações agressivas de bateria também podem encerrar o serviço.
- **PWA em segundo plano**: notificações com a aba oculta dependem da permissão do navegador e de a aba continuar viva; ao reconectar, notificações perdidas aparecem como toasts. O service worker mantém apenas o shell offline; as sessões exigem o hub na LAN.
- **Sem HTTPS embutido**: use na LAN ou via VPN/Tailscale. Para PWA instalável completa fora de `localhost`, coloque um proxy HTTPS na frente do hub (o Hub escuta HTTP puro).
- **APK debug**: assinado com chave de debug, para sideload; não é um build de loja.

## Roadmap

- [ ] Suporte a follow-up na fila e navegação de árvore/fork/clone de sessões pelo app
- [ ] HTTPS/TLS opcional no hub (PWA instalável em qualquer origem)
- [ ] Build assinado de release (AAB) e distribuição via GitHub Releases
- [ ] Suporte a iOS (Capacitor) para a mesma base
- [ ] Mais opções de notificação (som/vibração, agrupar por sessão, silenciar por horário)
- [ ] Suporte a mais idiomas na interface (pt-BR/en)

Sugestões e correções são bem-vindas — abra uma issue ou envie um PR seguindo o [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Contribuindo

Contribuições são muito bem-vindas! Leia o [`CONTRIBUTING.md`](CONTRIBUTING.md) antes de abrir um PR. Pontos importantes:

- **Commits em Conventional Commits**: `feat(escopo): ...`, `fix(escopo): ...`, `docs: ...`, `test: ...`, `refactor: ...`, `chore: ...`, etc.
- Mantenha o código, a UI e os novos textos em pt-BR (o app é em português), salvo correções de documentação em inglês.
- Rode os testes relevantes (`npm run test:visual` sempre que mexer na UI; `test:e2e`, `test:browser`, `test:native` quando aplicável).
- Para mudanças de UI, atualize as capturas em `docs/screens/` conforme necessário.

## Changelog

O histórico completo de versões está em [`CHANGELOG.md`](CHANGELOG.md). Última versão: **0.5.0** (links nativos, sessões em segundo plano, notificações de conclusão, imagens e anexos, comandos `/`, `@arquivos`, sessões salvas).

## Licença

MIT © [Dieik Ramos](https://github.com/DieikRamos). Veja [`LICENSE`](LICENSE).

## Agradecimentos

- [`pi`](https://pi.dev) e a comunidade de extensões do pi.
- Inspiração de interface: Paseo e Rex.
- Construído com React, Vite, Capacitor, marked, DOMPurify, lucide-react e Playwright.
