# Changelog

Todas as mudanças relevantes deste projeto são documentadas aqui. O formato segue
[Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o versionamento segue
[Semantic Versioning](https://semver.org/lang/pt-BR/).

## [Unreleased]

## [0.5.0] - 2026-12-17

### Added
- **Links nativos no Android**: plugin `PiBackgroundPlugin.openUrl` abre links
  (`http`, `https`, `mailto`, `tel`) via `Intent.ACTION_VIEW` no navegador do
  sistema; Capacitor Browser permanece como fallback. Links em markdown, blocos
  de raciocínio, saídas de ferramentas e mensagens do usuário são clicáveis.
- **Sessões em segundo plano**: sessões do hub continuam rodando quando o app é
  desconectado/minimizado; ao reconectar o app re-sincroniza o transcript.
- **Notificações de conclusão**: o hub detecta `agent_settled` (não abortado),
  enfileira uma notificação com título e prévia da resposta/erro (últimas 200) e
  transmite aos apps conectados.
- **Notificações no Android em segundo plano**: `BackgroundWatchService`
  (serviço em primeiro plano `dataSync`) consulta `GET /notifications` a cada 3 s,
  publica notificação do sistema no canal “Sessões do pi” e compartilha o cursor
  com o app; permissão `POST_NOTIFICATIONS` solicitada (Android 13+); serviço
  iniciado ao ir para segundo plano e parado ao voltar.
- **Endpoint HTTP** `GET /notifications?token=...&after=<seq>&baseline=1`.
- **Protocolo WS**: `hello.notificationCursor`, evento `notification`,
  `notifications_since` → `notifications`.
- **PWA**: toasts de conclusão, `Notification` do navegador com aba oculta e
  recuperação de notificações perdidas ao reconectar.
- **Links em texto puro**: componente `LinkifiedText` para blocos de raciocínio
  e saídas de ferramentas.
- Documentação madura em pt-BR e inglês (`README.md`, `README.en.md`,
  `web/README.md`), licença MIT, guia de contribuição, changelog e política de
  segurança; capturas da versão web desktop (`31-web-chat.png`,
  `32-web-sessions.png`).

### Changed
- Testes: `visual` 37 checks, `e2e` 61 checks, `browser` 23 checks, `native`
  7 checks; e2e cobre sessão rodando sem app conectado, fila HTTP e notificação;
  testes nativos simulam o plugin `PiBackground`.
- Versão do app Android atualizada para `versionCode 5` / `versionName 0.5.0`.

## [0.4.0] - 2026-12-17

### Added
- **Links externos**: links em markdown abrem no navegador do sistema no APK
  (Capacitor Browser) ou em nova aba na PWA, sem navegar o WebView.
- **Imagens como no pi**: renderização inline de anexos do usuário, imagens em
  resultados de ferramentas (`read`) e mensagens customizadas de extensões, com
  lightbox em tela cheia; imagens em markdown suportadas.
- **Anexos nos prompts**: botão de imagem no composer (galeria/câmera), colar,
  arrastar/soltar; até 4 imagens (PNG/JPEG/WebP/GIF), prévias com remover,
  redimensionamento até 1600 px e compressão no aparelho; validação e repasse
  de `images` pelo hub e pela extensão; suporte a *steer* com imagem.
- Mensagens do usuário renderizam markdown.
- `MAX_FRAME` do WebSocket do hub aumentado para 32 MB.

### Changed
- Versões 0.4.0 nos pacotes e no hub.
- Testes: `visual` 34 checks, `e2e` 50 checks, `browser` 22 checks, `native`
  4 checks.

## [0.3.0] - 2026-12-16

### Added
- **Comandos `/`**: paleta com comandos do `pi` (`get_commands`) + atalhos do
  app (`/new`, `/resume`, `/model`, `/thinking`, `/compact`, `/name`, `/abort`).
- **`@arquivos`**: autocomplete fuzzy dos arquivos da pasta da sessão (respeita
  `.gitignore` via `git ls-files` com fallback de varredura), inserindo
  `@caminho/relativo`.
- **Sessões salvas**: lista agrupada por pasta, leitura do armazenamento do
  `pi` (layout por pasta e flat), retomada via `pi --mode rpc --session <arquivo>`.
- Ações remotas: `list_commands`, `list_models`, `set_model`, `set_name`,
  `set_thinking_level`, `compact`, `list_files`, `list_sessions`, `resume_session`.
- UI: `ChoiceSheet`, `SavedSessions`, pickers de modelo/thinking na
  `ChatScreen`, seções de ativas/salvas na `SessionsScreen`.

### Changed
- Testes: `visual` 30 checks, `e2e` 43 checks, `browser` 16 checks.
- Versão 0.3.0 nos pacotes e no hub.

## [0.2.0] - 2026-12-16

### Added
- **Sessões gerenciadas pelo hub** (`pi --mode rpc` filho do hub; flag
  `PI_MOBILE_MANAGED=1` evita dupla conexão da extensão).
- **Diálogos de extensões no celular** (`confirm`, `select`, `input`, `editor`)
  para sessões do hub; `notify` vira toast.
- **Nova sessão pelo celular** com projetos recentes extraídos dos transcripts
  e caminho livre.
- **Encerrar sessão** do hub pelo menu lateral.
- **Shell Android** em Capacitor 7 (`native/`) e script `npm run apk`,
  ícones/splash próprios, APK debug.
- Correção de CORS no `/health` para o shell nativo (`http://localhost`).

### Changed
- Testes: `visual` 21 checks, `e2e` 32 checks, `browser` 9 checks, `native`
  3 checks.
- Versão 0.2.0.

## [0.1.0] - 2026-12-16

### Added
- Extensão do `pi` (`extension/index.ts`) com auto-start do hub, attach de
  sessões do terminal via WebSocket loopback, streaming de mensagens,
  raciocínio, ferramentas e status.
- Hub Node.js sem dependências (`hub/hub.mjs`): HTTP estático + WebSocket
  RFC 6455, pareamento por token/código de 6 caracteres, relay de eventos,
  comando `prompt` (com *steer*), `abort`, `compact`, `ping`.
- PWA mobile em React 19 + Vite (tema escuro, acento violeta) com pareamento,
  lista de sessões, chat, blocos de raciocínio, cartões de ferramenta,
  markdown, reconexão automática e service worker.
- Script `install-extension.mjs` para registrar a extensão em
  `~/.pi/agent/settings.json`.
- Comando `/mobile` no `pi` mostrando URLs da LAN e código de pareamento.
- Testes `visual-check` (21 checks com screenshots em `docs/screens/`).

[Unreleased]: https://github.com/DieikRamos/pi-mobile-app/compare/v0.5.0...HEAD
[0.5.0]: https://github.com/DieikRamos/pi-mobile-app/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/DieikRamos/pi-mobile-app/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/DieikRamos/pi-mobile-app/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/DieikRamos/pi-mobile-app/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/DieikRamos/pi-mobile-app/tree/v0.1.0
