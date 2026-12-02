<p align="center"><img src="docs/img/banner.png" alt="SIGAA IFC" width="100%"></p>

# SIGAA IFC

[![CI](https://github.com/JP-Redes/sigaa-ifc/actions/workflows/ci.yml/badge.svg)](https://github.com/JP-Redes/sigaa-ifc/actions/workflows/ci.yml)
[![APK](https://github.com/JP-Redes/sigaa-ifc/actions/workflows/android-apk.yml/badge.svg)](https://github.com/JP-Redes/sigaa-ifc/actions/workflows/android-apk.yml)
![Expo](https://img.shields.io/badge/Expo-SDK%2058-000020?logo=expo)
![Node](https://img.shields.io/badge/Node-22+-339933?logo=node.js&logoColor=white)

Aplicativo nativo (Expo / React Native) que redesenha o SIGAA do IFC, com uma API própria (Fastify) que faz o login no SIGAA e devolve JSON. Projeto de estudo, **não oficial**.

## Telas

> Imagens geradas com **dados fictícios** (modo demonstração do app).

| Login | Início | Turma + arquivos | Notas |
|:--:|:--:|:--:|:--:|
| <img src="docs/img/login.png" width="180"> | <img src="docs/img/inicio.png" width="180"> | <img src="docs/img/arquivos.png" width="180"> | <img src="docs/img/notas.png" width="180"> |

| Frequência | Perfil | Início (escuro) | Notas (escuro) |
|:--:|:--:|:--:|:--:|
| <img src="docs/img/frequencia.png" width="180"> | <img src="docs/img/perfil.png" width="180"> | <img src="docs/img/inicio-escuro.png" width="180"> | <img src="docs/img/notas-escuro.png" width="180"> |

## Instalar o APK

1. Abra a aba [**Releases**](https://github.com/JP-Redes/sigaa-ifc/releases) e baixe o `.apk` mais recente (ou, em *Actions → Compilar APK*, o artefato da última execução).
2. No Android, permita instalar de fontes desconhecidas para o navegador/gerenciador de arquivos.
3. Abra o app e entre com o usuário e a senha do SIGAA.

Para compilar: *Actions → Compilar APK (Android) → Run workflow*, ou crie uma tag `v0.1.0`. Antes, defina em *Settings → Secrets and variables → Actions → Variables* a variável **`API_URL`** (ex.: `https://api.seudominio.com`). Alternativa com EAS: [docs/APK.md](docs/APK.md).

## Testar sem servidor

Sem `EXPO_PUBLIC_API_URL`, o app abre com o botão **Ver demonstração** e dados fictícios.

Aplicativo de celular (React Native + Expo) que redesenha a experiência do SIGAA do IFC, com uma interface limpa e fluida, e uma API própria que lê o SIGAA em nome do aluno.

> **Projeto não oficial.** Não tem vínculo com o IFC nem com a equipe do SIGAA. A marca do IFC não faz parte do repositório (há só uma imagem provisória no lugar da logo).

## O que o app mostra
Início (semana, próximas atividades, último aviso) · Turmas (professores, notas AV1–AV3, frequência, postagens do professor, download e visualização de materiais) · Notas e histórico (MC/IRA) · Frequência com faltas por dia e limite de 25% · Tarefas e avaliações · Perfil com tema escuro.

## Como funciona
```
App (Expo)  ──HTTPS──▶  nginx / Cloudflare  ──▶  API (Node + Fastify, Docker)  ──▶  SIGAA
```
A API faz o login no SIGAA com os dados do aluno, mantém a sessão só na memória e devolve JSON. O app guarda apenas um token de sessão no cofre do aparelho; a senha não é gravada em nenhum lugar.

| Pasta | Conteúdo |
|---|---|
| [`api/`](api) | Backend: leitores das páginas do SIGAA, sessões, limites e proteções, Docker |
| [`app/`](app) | App Expo/React Native (TypeScript) |
| [`docs/`](docs) | [Segurança](docs/SEGURANCA.md) e [gerar o APK](docs/APK.md) |

## Rodando localmente
Requisitos: Node 22+.

```bash
# API
cd api && npm ci && npm test && npm run dev        # http://localhost:3000

# App (em outro terminal)
cd app && npm ci
cp .env.example .env                               # ajuste EXPO_PUBLIC_API_URL (https://...)
npx expo start
```
Sem `EXPO_PUBLIC_API_URL`, o app abre em modo demonstração com dados fictícios. Fora do desenvolvimento, o app só aceita API em `https://`.

## Publicando
- API: [`api/README.md`](api/README.md) (Docker + nginx).
- APK para a turma: [`docs/APK.md`](docs/APK.md).
- Antes de abrir para outras pessoas, leia [`docs/SEGURANCA.md`](docs/SEGURANCA.md): quem usa entrega a senha do SIGAA ao servidor de quem hospeda a API, e vale combinar com a TI do IFC.

## Privacidade
Não versione `.env`, `portal.html`, `notas.html` nem HARs: contêm dados pessoais (o `.gitignore` já ignora). Os testes usam dados fictícios.
