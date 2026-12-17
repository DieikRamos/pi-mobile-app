# Contributing to Pi Mobile

Obrigado pelo interesse em contribuir! Este documento resume o fluxo de
desenvolvimento, os padrões de código e as regras de commits.

## Código de conduta

Seja respeitoso e colaborativo. Discussões técnicas são bem-vindas; ataques
pessoais, discriminação ou assédio não são tolerados.

## Conventional Commits (obrigatório)

Todos os commits devem seguir [Conventional Commits](https://www.conventionalcommits.org/):

```text
<tipo>(<escopo opcional>): <descrição curta>
```

Tipos usados neste repositório:

| Tipo | Quando usar |
| --- | --- |
| `feat` | Nova funcionalidade para o usuário |
| `fix` | Correção de bug |
| `docs` | Documentação (README, comentários, guias) |
| `test` | Testes, fixtures e capturas geradas por testes |
| `refactor` | Refatoração sem mudança de comportamento |
| `perf` | Melhoria de desempenho |
| `chore` | Manutenção, dependências, build, licença, configuração |
| `ci` | Workflows de integração contínua |
| `build` | Sistema de build (web, Gradle, Capacitor) |
| `revert` | Reversão de um commit anterior |

Escopos sugeridos: `hub`, `extension`, `web`, `native`, `android`, `visual`,
`docs`, `deps`, `compat`, `protocol`.

Exemplos:

```text
feat(web): add image lightbox to tool results
fix(hub): keep managed sessions alive when app disconnects
docs: add web/PWA screenshots to README
test(visual): capture desktop web version screenshots
chore: add MIT license and security policy
```

Regras:
- Descrição no imperativo e em inglês (o código e o repositório usam inglês nos
  commits; a UI e os textos do app ficam em pt-BR).
- Sem ponto final na primeira linha; limite ~72 caracteres.
- Use o corpo do commit para explicar o *porquê* quando necessário.
- Quebre em commits pequenos e coesos (um assunto por commit).

## Configuração de desenvolvimento

Requisitos: Node.js 22+, `pi` instalado, Google Chrome/Chromium (testes) e,
para o APK, Android SDK platform 35 + JDK 21.

```bash
npm install
npm --prefix web install

npm run build        # compila web/dist
npm run hub          # sobe o hub em :8787
npm run dev:web      # Vite dev server :5173 com proxy para :8787
```

Instale a extensão para testar no seu `pi`:

```bash
node scripts/install-extension.mjs
pi    # dentro do pi: /mobile
```

## Testes

| Script | O que cobre | Requisitos |
| --- | --- | --- |
| `npm run test:visual` | UI determinística + screenshots em `docs/screens/` (37 checks) | Chrome/Chromium |
| `npm run test:e2e` | `pi` real + modelo real via RPC (61 checks) | `pi` autenticado |
| `npm run test:browser` | Chrome móvel real + hub + `pi` real (23 checks) | Chrome + `pi` autenticado |
| `npm run test:native` | Origem Capacitor simulada + plugin nativo (7 checks) | Chrome/Chromium |

- Rode `npm run test:visual` sempre que alterar UI/CSS e atualize as capturas em
  `docs/screens/` se necessário (elas são versionadas e usadas no README).
- Rode `npm run apk` ao alterar código nativo Android (`native/android/app/src/main/java`,
  manifesto, plugins ou dependências Capacitor).
- Não faça commit de arquivos gerados/ignorados: `web/dist`, `dist/`, `.tmp/`,
  `node_modules/`, `native/android/build/`.

## Estilo de código

- TypeScript estrito no app web (`npm --prefix web run build` roda `tsc -b`).
- Componentes React funcionais e hooks; estado da ponte em `web/src/lib/useBridge.ts`.
- CSS centralizado em `web/src/app.css` (tema escuro + acento violeta); mantenha
  a estética mobile-first e o layout centralizado em telas grandes.
- Textos da interface em **pt-BR**; comentários e commits em inglês.
- Hub sem dependências de produção; mantenha `hub/hub.mjs` em Node puro (HTTP +
  WebSocket próprios).
- Extensão do `pi` em `extension/index.ts` sem build (TypeScript carregado direto).
- Android: Java em `native/android/app/src/main/java/com/pimobile/app/`; use os
  canais de notificação existentes e mantenha o serviço `BackgroundWatchService`
  em conformidade com as permissões do manifesto.

## Fluxo de pull request

1. Crie uma branch a partir de `main` (ex.: `feat/image-lightbox`).
2. Faça commits pequenos em Conventional Commits.
3. Rode os testes relevantes e, se possível, `npm run test:visual`.
4. Atualize README/README.en/web/README e CHANGELOG se a mudança for visível.
5. Abra o PR descrevendo o problema, a solução, evidências (screenshots/logs)
   e como testar.

## Reportando bugs e sugerindo melhorias

Abra uma issue com:
- versão/commit e ambiente (Android/PWA, navegador, Node, `pi`);
- passos para reproduzir, comportamento esperado e observado;
- logs do hub (`~/.pi/agent/mobile-bridge/hub.log`) quando relevante, sem
  expor tokens ou dados sensíveis.

Para vulnerabilidades, siga [`SECURITY.md`](SECURITY.md) em vez de abrir issue pública.
