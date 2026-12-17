# Pi Mobile — Versão Web (PWA)

A versão web do Pi Mobile é uma **PWA instalável** feita em **React 19 + Vite 6 + TypeScript**, servida pelo hub local (`hub/hub.mjs`) a partir de `web/dist`. Ela compartilha 100% da interface e da lógica com o app Android (Capacitor) e pode ser usada em qualquer navegador moderno na mesma rede do computador que roda o `pi`.

> Documentação completa do projeto (instalação, extensão do `pi`, APK, notificações, protocolo e segurança): [`../README.md`](../README.md) · [English](../README.en.md).

## Capturas

<table>
  <tr>
    <td align="center" width="50%"><img src="../docs/screens/32-web-sessions.png" width="520" alt="Tela de sessões da versão web no desktop" /><br/><sub><strong>Sessões</strong> — ativas e salvas por pasta</sub></td>
    <td align="center" width="50%"><img src="../docs/screens/31-web-chat.png" width="520" alt="Chat da versão web no desktop" /><br/><sub><strong>Chat</strong> — streaming, ferramentas, imagens e links</sub></td>
  </tr>
  <tr>
    <td align="center" width="50%"><img src="../docs/screens/16-slash-commands.png" width="200" alt="Paleta de comandos /" /><br/><sub><strong>Comandos <code>/</code></strong></sub></td>
    <td align="center" width="50%"><img src="../docs/screens/30-real-custom-image-link.png" width="200" alt="Mensagem customizada com imagem e link" /><br/><sub><strong>Imagens e links</strong></sub></td>
  </tr>
</table>

As capturas em `../docs/screens/` são geradas automaticamente por `npm run test:visual` e `npm run test:browser` na raiz do repositório.

## O que a versão web oferece

- Pareamento por QR/link `#pair=CODIGO` ou digitando endereço + código.
- Lista de **sessões ativas** e **sessões salvas** do `pi` agrupadas por pasta, com retomada de qualquer sessão salva.
- Chat ao vivo com streaming, raciocínio recolhível, markdown, blocos de código com cópia, tabelas, imagens e links clicáveis.
- Cartões de ferramentas expansíveis com saída ao vivo e imagens de resultado.
- Composer com paletas `/` (comandos do `pi` + atalhos do app) e `@` (arquivos do projeto), anexo de imagens (galeria/câmera, colar, arrastar), até 4 imagens por mensagem.
- Diálogos de extensões (`confirm`, `select`, `input`, `editor`) em sessões do hub e toasts para `notify` e para conclusão de sessão.
- Notificações: toast no app aberto; `Notification` do navegador quando a aba está oculta com permissão; recuperação de notificações perdidas ao reconectar.
- PWA instalável com service worker (shell offline) e manifest (`public/manifest.webmanifest`).

## Rodar localmente

```bash
# na raiz do repositório
npm install
npm --prefix web install
npm run build        # gera web/dist (tsc + Vite)
npm run hub          # hub em http://0.0.0.0:8787 (serve web/dist)
```

Abra `http://<ip-do-computador>:8787` no celular (mesma rede Wi‑Fi) ou no desktop.

### Desenvolvimento

```bash
npm run dev:web      # Vite em http://localhost:5173 com proxy de /ws, /health e /pi-mobile.apk para :8787
```

O proxy de desenvolvimento está em [`vite.config.ts`](vite.config.ts).

## Estrutura do app web

```text
web/
├── index.html
├── vite.config.ts
├── public/
│   ├── manifest.webmanifest
│   ├── sw.js                  # service worker (shell offline)
│   └── icons/                 # ícones PWA (SVG + PNGs)
└── src/
    ├── main.tsx
    ├── App.tsx                # pareamento, persistência da conexão
    ├── app.css                # design system (dark + violeta)
    ├── types.ts
    ├── components/
    │   ├── Pairing.tsx        # tela de pareamento (endereço + código)
    │   ├── SessionsScreen.tsx # sessões ativas + salvas por pasta
    │   ├── ChatScreen.tsx     # sessão, comandos, pickers, diálogos, notificações
    │   ├── Composer.tsx       # texto, / comandos, @ arquivos, anexos de imagem
    │   ├── MessageItem.tsx    # mensagens de usuário/assistente/ferramenta/custom
    │   ├── ImageBlock.tsx     # imagem + lightbox em tela cheia
    │   ├── Markdown.tsx       # markdown sanitizado com links externos
    │   ├── LinkifiedText.tsx  # links clicáveis em texto puro
    │   ├── ToolCard.tsx       # cartão expansível de ferramenta (texto + imagens)
    │   ├── SavedSessions.tsx  # lista de sessões salvas
    │   ├── ChoiceSheet.tsx    # picker genérico (modelos, thinking)
    │   ├── DialogPrompt.tsx   # diálogos de extensão
    │   ├── NewSessionSheet.tsx
    │   ├── Drawer.tsx         # menu lateral de sessões
    │   └── ...
    └── lib/
        ├── useBridge.ts       # WebSocket, estado, comandos, notificações, cursor
        ├── events.ts          # redução de eventos do pi (streaming, ferramentas)
        ├── commands.ts        # comandos built-in e mescla
        ├── images.ts          # validação/resize/compressão de anexos
        ├── links.ts           # abertura externa de links (plugin nativo ou window.open)
        ├── background.ts      # plugin PiBackground (APK) + Notification (PWA) + cursor
        ├── markdown.ts        # marked + DOMPurify + sanitização de URLs
        └── format.ts
```

## Build e PWA

```bash
npm --prefix web run build
npm --prefix web run preview
```

- `web/dist` é ignorado pelo Git e gerado pelo build; o hub o serve diretamente.
- O manifest e o service worker ficam em `web/public/` e são copiados para `web/dist` pelo Vite.
- Para instalar como PWA, sirva por `http://<ip>:8787` (ou HTTPS via proxy reverso). Em `localhost` o Chrome também oferece instalação.
- O service worker (`public/sw.js`) guarda o shell (`/`, `index.html`, manifest e ícones) e atualiza o cache em segundo plano.

## Testes que cobrem a versão web

```bash
npm run test:visual    # 37 checks — UI mobile + capturas desktop web (docs/screens/31-web-*.png, 32-web-*.png)
npm run test:browser   # 23 checks — Chrome móvel real contra hub + pi real
npm run test:native    # 7 checks  — origem nativa Capacitor + plugin PiBackground
```

Veja a matriz completa de testes e o detalhamento de cada um no [`README` principal](../README.md#desenvolvimento-e-testes).

## Observações

- A PWA fala com o hub via WebSocket (`/ws?token=...`) e HTTP (`/health`, `/notifications`, `/pi-mobile.apk`). O `/health` e `/notifications` têm CORS liberado para o shell nativo; o WebSocket autentica por token ou código de pareamento.
- Sem HTTPS embutido no hub; para instalar a PWA fora de `localhost` em outro dispositivo, use um proxy HTTPS (ex.: Caddy/Nginx) ou a rede local via `http://`.
- A versão web não tem acesso ao serviço em segundo plano Android; notificações com a aba oculta usam a API `Notification` do navegador.

## Licença

MIT © [Dieik Ramos](https://github.com/DieikRamos). Veja [`../LICENSE`](../LICENSE).
