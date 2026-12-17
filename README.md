# Pi Mobile

Seu **pi** local, no seu bolso. Uma extensão do pi + um app web instalável (PWA) que conversa com todas as suas sessões do pi pela rede local (Wi‑Fi), sem nuvem.

<p align="center">
  <img src="docs/screens/03-chat.png" width="260" alt="Chat do Pi Mobile" />
  <img src="docs/screens/02-sessions.png" width="260" alt="Sessões ativas" />
  <img src="docs/screens/05-streaming.png" width="260" alt="Streaming com ferramenta em execução" />
</p>

---

## Como funciona

```
┌────────────────────┐        Wi‑Fi / LAN         ┌──────────────────────────────┐
│  Celular (PWA)     │  WS /ws  (token/código)   │  hub  (Node, zero deps)       │
│  Pi Mobile         │  ◄──────────────────────►  │  :8787  serve o app + relay   │
└────────────────────┘                            └──────────────┬───────────────┘
                                                                 │ WS /ext (loopback)
                                                     ┌───────────┴───────────┐
                                                     │  pi (terminal)        │
                                                     │  extensão pi-mobile   │
                                                     │  sessão ao vivo       │
                                                     └───────────────────────┘
```

- **Extensão do pi** (`extension/`): carregada em todo `pi` interativo. Ao iniciar uma sessão, sobe o **hub** (se ainda não estiver rodando), conecta-se a ele e transmite ao vivo mensagens, raciocínio, chamadas de ferramenta, status e diálogos de UI. Recebe comandos do celular: `prompt` (vira *steer* automático quando o pi está ocupado), `abort`, `compact`.
- **Hub** (`hub/hub.mjs`): servidor Node **sem dependências** com HTTP + WebSocket próprio. Serve o app compilado (`web/dist`), mantém a lista de sessões ativas e o transcript de cada uma (para quem entra no meio do caminho) e roteia eventos/comandos entre celular ↔ sessões.
- **App** (`web/`): React + Vite + TypeScript. Instalável na tela de início (manifest + service worker). UI escura com acento violeta, inspirada no Paseo (cartões, status, navegação nativa) e no Rex (sessões com status, tipografia mono, terminal-ish).

Várias sessões do pi abertas ao mesmo tempo aparecem como cartões independentes no app: você troca de sessão pelo menu lateral (`☰`).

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
2. Toque em **Adicionar à tela de início** (Chrome: menu ⋮ → *Instalar app / Adicionar à tela inicial*; iOS Safari: Compartilhar → *Adicionar à Tela de Início*) para usar em tela cheia como app.
3. Escolha a sessão e converse. Se o pi estiver trabalhando, novas mensagens vão como **steer** (entram no próximo turno); o botão ■ interrompe.

> O app depende de estar na mesma rede do computador onde o pi roda. Se quiser acesso fora de casa, use uma VPN (ex.: Tailscale — o IP `100.x` aparece automaticamente na lista do `/mobile`).

## O que dá para fazer no app

- **Sessões ativas**: nome (ou pasta do projeto), prévia limpa da última mensagem, modelo, status (`ocioso`, `trabalhando`, `aguardando você`), tempo desde a última atividade.
- **Chat ao vivo**: streaming de texto token a token, bloco de **raciocínio** recolhível, markdown completo (títulos, listas, tabelas, blocos de código com botão *Copiar*, código inline), imagens.
- **Ferramentas**: cada chamada vira um cartão expansível com ícone, argumentos, saída ao vivo, status (executando / ok / erro) e duração; `bash` mostra a última linha da saída enquanto roda.
- **Controle**: enviar mensagem, *steer* durante execução, interromper (abort), compactar contexto.
- **Múltiplas sessões**: menu lateral para alternar entre sessões ou voltar à lista; a última sessão aberta é lembrada.
- **Reconexão automática**: se o Wi‑Fi cair, o hub reiniciar ou você trocar de rede, o app reconecta e re-sincroniza o transcript; a extensão re-sobe o hub sozinha se ele morrer.
- **Aviso de UI bloqueante**: se o pi pedir uma confirmação no terminal (`ctx.ui.confirm/select/...`), o app mostra “O pi precisa de você no terminal”.

## Segurança

- O hub escuta em `0.0.0.0:8787` (ajustável com `PI_MOBILE_PORT`). O app e o WebSocket do celular exigem **token de 32 hex** ou o **código de pareamento** de 6 caracteres; conexões sem credencial válida são recusadas.
- O estado fica em `~/.pi/agent/mobile-bridge/` (`token`, `state.json`, `hub.log`), com permissão `0600`. O token é estável entre reinícios do hub.
- Conexões de extensão em `/ext` são aceitas de `localhost` (o pi roda na mesma máquina); o app só entra com token/código.
- Nada sai da rede local — sem telemetria, sem nuvem. Use apenas em redes confiáveis (ou atrás de VPN).

## Desenvolvimento

```bash
npm run build          # compila web/dist
npm run hub            # roda o hub manualmente (porta 8787)
npm run dev:web        # Vite dev server (proxy /ws e /health → 8787)

npm run test:visual    # 15 checks + screenshots determinísticos em docs/screens/
npm run test:e2e       # pi real em modo RPC + modelo real: 18 checks
```

- `scripts/visual-check.mjs`: sobe um hub isolado (porta 8799, estado em `.tmp/`), simula duas sessões do pi, abre o Chrome em viewport móvel (412×915 @2x) e valida pareamento, lista de sessões, chat, drawer, streaming com ferramenta rodando, expansão de ferramenta, streaming de texto e **abort**. Gera as capturas em `docs/screens/`.
- `scripts/e2e-test.mjs`: sobe o **pi de verdade** (`pi --mode rpc --no-session -e extension/index.ts`), confia no auto-start do hub pela extensão, conecta como app, envia um prompt real, verifica o streaming da resposta, o snapshot do transcript para quem entra depois, a rejeição de código errado e a **recuperação após matar o hub** (extensão re-spawna e re-anexa a sessão com transcript).
- `scripts/gen-icons.mjs`: gera os ícones PNG a partir do SVG da marca (Chrome headless).
- `scripts/install-extension.mjs [--remove]`: adiciona/remove a extensão em `~/.pi/agent/settings.json` (com backup).

### Variáveis de ambiente

| Variável | Padrão | Função |
| --- | --- | --- |
| `PI_MOBILE_PORT` | `8787` | Porta do hub |
| `PI_MOBILE_HOST` | `0.0.0.0` | Interface de escuta do hub |
| `PI_MOBILE_STATE_DIR` | `~/.pi/agent/mobile-bridge` | Estado (token, state.json, log) |
| `PI_MOBILE_HUB_PATH` | `<repo>/hub/hub.mjs` | Caminho do hub usado pela extensão |

### Protocolo (resumo)

- **Extensão → hub** (`/ext`): `attach` (sessão + transcript), `event` (eventos normalizados do pi: `message_start/update/end`, `tool_execution_start/update/end`, `agent_start/settled`, `ui_prompt_start/end`, `session_info_changed`, `model_select`, `thinking_level_select`, `session_compact`), `state` (patch de metadados/status), `cmd_result`.
- **App → hub** (`/ws?token=...`): `subscribe {sessionId}`, `cmd {id, sessionId, command}`, `ping`. O hub envia `hello`, `sessions`, `session` (snapshot completo), `session_state`, `event`, `session_removed`, `cmd_result`.
- **Comandos**: `prompt {text, behavior?}`, `abort`, `compact`, `ping`.

## Estrutura

```
pi-mobile-app/
├── extension/         extensão do pi (jiti/TS, sem build)
│   ├── index.ts
│   └── package.json   manifest de pacote pi
├── hub/
│   └── hub.mjs        HTTP + WebSocket (RFC 6455) sem dependências
├── web/               app React + Vite + TS (PWA)
│   ├── public/        manifest, service worker, ícones
│   └── src/
├── scripts/           visual-check, e2e-test, gen-icons, install-extension
├── docs/screens/      capturas geradas pelo visual-check
└── package.json
```

## Limitações e próximos passos

- **Diálogos de extensão** (`confirm/select/input` de outras extensões) ainda são respondidos apenas no terminal; o app mostra o aviso de espera.
- **Criar sessões novas pelo celular** (escolher pasta e rodar `pi`) ainda não existe — o app mostra as sessões que já estão rodando.
- O app é um **PWA** (instalável, offline shell, tela cheia). Para publicar na Play Store/App Store, dá para embrulhar com Capacitor apontando para o mesmo hub — o protocolo não muda.
- Sem HTTPS embutido: use na LAN ou via VPN. (Se precisar de HTTPS, coloque um proxy reverso na frente do hub.)
