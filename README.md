<p align="center"><img src="docs/img/banner.png" alt="SIGAA IFC" width="100%"></p>

# SIGAA IFC

[![CI](https://github.com/JP-Redes/sigaa-ifc/actions/workflows/ci.yml/badge.svg)](https://github.com/JP-Redes/sigaa-ifc/actions/workflows/ci.yml)
![Expo](https://img.shields.io/badge/Expo-SDK%2058-000020?logo=expo)
![Vibe coded](https://img.shields.io/badge/feito%20com-vibe%20coding-8A2BE2)

Um app de celular que redesenha o SIGAA do IFC: mais limpo, rápido e pensado para o dia a dia do aluno.

Projeto **vibecodado**: idealizado por mim e construído em conversa com o [Claude](https://claude.ai), do design à API. Nasceu como estudo e curiosidade, **sem vínculo oficial com o IFC**.

## O que tem

- **Início:** aula de hoje, semana, próximas atividades e média
- **Turmas:** professor, notas, frequência e postagens, com **Abrir** e **Baixar** para os materiais
- **Notas e frequência:** faltas por dia e limite de 25%
- **Perfil:** progresso do curso, MC/IRA e **tema escuro**

## Telas

> Imagens com **dados fictícios** (modo demonstração).

| Login | Início | Turma | Notas |
|:--:|:--:|:--:|:--:|
| <img src="docs/img/login.png" width="180"> | <img src="docs/img/inicio.png" width="180"> | <img src="docs/img/arquivos.png" width="180"> | <img src="docs/img/notas.png" width="180"> |

| Frequência | Perfil | Início (escuro) | Notas (escuro) |
|:--:|:--:|:--:|:--:|
| <img src="docs/img/frequencia.png" width="180"> | <img src="docs/img/perfil.png" width="180"> | <img src="docs/img/inicio-escuro.png" width="180"> | <img src="docs/img/notas-escuro.png" width="180"> |

## Como funciona

```
App (Expo / React Native)  ──HTTPS──▶  API (Node + Fastify)  ──▶  SIGAA
```

A API entra no SIGAA com os dados do aluno e devolve JSON para o app. O app só guarda um token de sessão no cofre do aparelho; a senha não é gravada.

## Baixar

APK para Android na aba [**Releases**](https://github.com/JP-Redes/sigaa-ifc/releases).

## Aviso

Projeto pessoal e não oficial. Use por sua conta e risco e só com a sua própria conta.
