# Como contribuir

Obrigado pelo interesse no **SIGAA IFC**! Este é um projeto pessoal e não oficial, mas contribuições são bem-vindas.

## Antes de começar

- **Dúvidas e ideias:** use as [Discussions](https://github.com/JP-Redes/sigaa-ifc/discussions).
- **Problemas:** abra uma [issue](https://github.com/JP-Redes/sigaa-ifc/issues/new/choose) pelo modelo.
- **Falhas de segurança:** nunca em público. Veja o [`SECURITY.md`](SECURITY.md).

> ⚠️ Nunca coloque em issues, PRs, testes ou imagens: senhas, cookies, HTML real do SIGAA, notas ou dados pessoais. Use dados fictícios.

## Ambiente

Requisitos: Node 24 (mínimo 22).

```bash
# API
cd api && npm ci && npm test && npm run dev

# App (sem EXPO_PUBLIC_API_URL ele abre em modo demonstração)
cd app && npm ci && npx expo start
```

Detalhes em [`api/README.md`](api/README.md) e [`app/README.md`](app/README.md).

## Antes de abrir o PR

- [ ] `npm test` e `npx tsc --noEmit` na API
- [ ] `npm run typecheck` e o teste da agenda no app
- [ ] Se mudou um tipo da API, `app/src/data/types.ts` continua igual a `api/src/types.ts` (a CI confere)

## Padrões

**Branch:** nome curto em português, com hífens (`semestres-anteriores`, `correcoes-da-revisao`).

**Commits e título do PR:** `Área: resumo`, em português, com a área entre `API`, `App`, `CI`, `APK`, `Docs` ou `Revisão`.

```
API: corrige o semestre das notas
App: animações nas telas e opção de salvar a senha
Docs: adiciona a licença MIT
```

**Descrição do PR:** siga o modelo (Resumo, O que muda, Como testei, Pontos de atenção, Depois do merge, Release).

**Labels:** área (`api`, `app`, `ci`) e tipo (`bug`, `enhancement`, `seguranca`, `documentation`, `dependencias`). **Milestone:** a versão em que o PR vai sair.

## Versões

Versionamento semântico (`vX.Y.Z`). Cada tag `v*` gera o APK e a Release; o passo a passo está em [`docs/APK.md`](docs/APK.md).

## Licença

Ao contribuir, você concorda que sua contribuição seja distribuída sob a [licença MIT](LICENSE) do projeto.
