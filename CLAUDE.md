# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

App Android não oficial para o SIGAA do IFC. São dois projetos npm independentes, sem workspace na raiz (rode os comandos dentro de cada pasta):

```
app/ (Expo SDK 58 / React Native)  ──HTTPS──▶  api/ (Node 24 + Fastify 5)  ──▶  SIGAA (HTML/JSF)
```

Código, identificadores, comentários, commits e documentação são em português.

## Comandos

```bash
# api/
npm ci
npm run dev                          # tsx watch, porta 3000
npm run typecheck
npm test
npx tsx --test src/parse.test.ts                                      # um arquivo
npx tsx --test --test-name-pattern="login" src/seguranca.test.ts      # testes pelo nome

# app/
npm ci
npx expo start                       # sem EXPO_PUBLIC_API_URL abre em modo demonstração
npm run typecheck                    # também confere o contrato de tipos com a API
npx tsx --test src/data/agendaLogica.test.ts
npx expo install --check             # antes de atualizar dependências: React, TypeScript e nativos seguem o Expo
```

Não há linter. A CI roda exatamente o typecheck e os testes acima. `npm test` da API lista os arquivos um a um no `package.json`: um `*.test.ts` novo precisa ser acrescentado lá, e um teste novo do app, em `.github/workflows/ci.yml`.

`npm run debug:html` (api, com `SIGAA_USER`/`SIGAA_PASS`) entra no SIGAA real e salva HTML com dados pessoais para ajustar os leitores.

## API

Não há banco: sessões, caches e limites ficam na memória do processo e somem ao reiniciar.

- `app.ts`: todas as rotas, dentro de `criarApp()`. `server.ts` só sobe o servidor.
- `sigaa.ts`: `SigaaClient`, com os cookies de um aluno. O SIGAA é JSF: "clicar" num link significa reenviar o formulário da página com os campos escondidos mais o par do `onclick` (`jsfcljs`), ou `jscook_action` no menu do portal. Por isso toda navegação parte do HTML da página anterior.
- `parse.ts` (portal, notas, aulas), `parse-turma.ts` (seções da turma), `parse-docs.ts` (documentos): leitores puros, HTML → tipos de `types.ts`, testados com HTML fictício. Carregam o HTML com `carregarHtml` (`util.ts`), nunca `cheerio.load` direto: ele recusa páginas aninhadas demais, que travariam a API pelo `domutils` 3 (alertas Dependabot #11 a #16).
- `seguranca.ts`: primitivas genéricas (`Sessoes`, `Limites`, `Tentativas`, `Vagas`, `EmAndamento`).

Regras que atravessam os arquivos:

- **O SIGAA guarda a "turma aberta" na sessão dele.** Toda ida ao SIGAA depois do login passa por `serial(s, fn, sinal)`, que roda uma operação por vez em cada sessão, e a turma é sempre reaberta do zero. Chamadas concorrentes na mesma sessão misturam dados de turmas.
- **Turma vinda do cliente é resolvida por `acharTurma`**, que só aceita turmas do próprio aluno. Turmas em andamento abrem pelo portal; as encerradas e as de semestres anteriores, por "Ver turmas anteriores".
- **Limites são por usuário, nunca por taxa de IP**: no Wi-Fi do campus a turma inteira sai pelo mesmo IP. Por IP só existe o teto de logins simultâneos.
- **Cancelamento:** logout, sessão expirada ou app que desistiu abortam o que está em andamento, via `sinalDoCliente` e `client.encerrar()`. Rotas novas e demoradas devem repassar o sinal.
- **Falha parcial não derruba a resposta:** em `/me` e `/detalhes`, histórico ou turma indisponível vira log de aviso e campo ausente.
- Erros para o app saem como `ErroHttp`/`SigaaError` com mensagem em português; a senha e o corpo nunca vão para o log.

`seguranca.test.ts` também testa as rotas de ponta a ponta contra um SIGAA falso (servidor HTTP local). Antes de mexer em login, sessão, arquivos ou documentos, leia `docs/SEGURANCA.md` e mantenha-o atualizado.

## App

- `App.tsx` concentra a navegação e o estado global: não há biblioteca de rotas nem de estado. As abas são `useState`, todas dentro de um único `ScrollView`, e o botão voltar do Android é tratado ali. As telas recebem dados por props.
- `src/data/api.ts` é a única porta para a API do projeto (`chamar`), fora os downloads, em `arquivos.ts` e `documentos.ts`. Cada função de leitura devolve `mock.ts` quando não há `API_URL`: **rota ou campo novo precisa de dado fictício equivalente**, senão o modo demonstração quebra.
- O carregamento tem etapas: cópia local, depois `/me`, depois `/detalhes` (lento, pois abre cada turma). As telas precisam funcionar com `detalhes` ainda nulo.
- **Tipos duplicados:** `src/data/types.ts` precisa casar com `api/src/types.ts`; `types.contrato.ts` faz o typecheck falhar se divergirem. Mude os dois juntos.
- **Tema:** `colors` é um objeto mutável trocado por `aplicarTema`. Use `themed(() => ({...}))` no lugar de `StyleSheet.create`, e não copie `colors.x` para constantes de módulo, que ficariam presas ao tema inicial.
- Animações usam só a `Animated` do React Native, pelos componentes de `components/anim.tsx`, que respeitam "Remover animações".
- Token e senha salva ficam só no `SecureStore`. Tudo em `EXPO_PUBLIC_*` é público.
- Lógica testável fica separada do que depende do Expo (`agendaLogica.ts` e `agenda.ts`), pois os testes rodam em Node.

`app/android/` é gerado por `expo prebuild`; ajustes nativos vão em `app/plugins/`. O plugin `assinatura-android.js` edita o `build.gradle` por regex e falha de propósito se o modelo do Expo mudar.

## Versões

Uma tag `v*` dispara `android-apk.yml`, que compila, assina e publica o APK e o `versao.json` na Release; os apps instalados leem esse arquivo para avisar da atualização. Atualize `version` em `app/app.json` e `app/package.json` antes. Use tag anotada: as linhas `- ...` da mensagem viram as novidades mostradas no app. A chave de assinatura não pode mudar, senão o APK não instala por cima. Passo a passo em `docs/APK.md`.

O deploy da API é separado: `docker compose -p sigaa-api up -d --build` em `api/` (sem o `-p`, o Docker cria uma segunda API com o nome `api`). Versões antigas do app continuam em uso, então mudanças na API devem ser compatíveis com elas.

## Contribuição

- Branch: nome curto em português com hífens (`semestres-anteriores`).
- Commits e título do PR: `Área: resumo`, com área `API`, `App`, `CI`, `APK`, `Docs` ou `Revisão`. A descrição segue `.github/pull_request_template.md`.
- Nunca use HTML real do SIGAA, notas ou dados pessoais em testes, issues ou imagens: só dados fictícios.
