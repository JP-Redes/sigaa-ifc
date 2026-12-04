<p align="center"><img src="docs/img/banner.png" alt="SIGAA IFC" width="100%"></p>

# SIGAA IFC

[![CI](https://github.com/JP-Redes/sigaa-ifc/actions/workflows/ci.yml/badge.svg)](https://github.com/JP-Redes/sigaa-ifc/actions/workflows/ci.yml)
![Expo](https://img.shields.io/badge/Expo-SDK%2058-000020?logo=expo)
![Vibe coded](https://img.shields.io/badge/feito%20com-vibe%20coding-8A2BE2)

Um app de celular que redesenha o SIGAA do IFC: mais limpo, rápido e pensado para o dia a dia do aluno.

Projeto **vibecodado**: idealizado por mim e construído em conversa com o [Claude](https://claude.ai), do design à API. Nasceu como estudo e curiosidade, **sem vínculo oficial com o IFC**.

## O que tem

- **Início:** aula de hoje, semana, próximas atividades, média e **seletor de semestre** (as turmas dos semestres anteriores aparecem na aba Turmas, com materiais, notas e frequência daquela época)
- **Login:** opção **"Salvar senha neste celular"** (desligada por padrão), guardada só no cofre do aparelho
- **Turmas:** professor, notas, frequência e postagens: o **texto que o professor escreve** em cada tópico, **tarefas com prazo**, avisos de aula cancelada e **Abrir** e **Baixar** para os materiais
- **Agenda:** aulas da semana, prazos e suas próprias marcações (provas, trabalhos, lembretes), salvas só no celular
- **Plano de ensino e programa** de cada turma: cronograma, avaliações, ementa, objetivos e conteúdo
- **Notas e frequência:** faltas por dia e limite de 25%
- **Perfil:** progresso do curso, MC/IRA, **documentos** (comprovante de matrícula, declaração de vínculo, atestado de frequência) e **tema escuro**
- **Animações:** telas que deslizam, listas em cascata, botões que reagem ao toque e barras que enchem; somem se o celular estiver com "Remover animações" ligado

## Telas

> Imagens com **dados fictícios** (modo demonstração).

| Login | Início | Turma | Notas |
|:--:|:--:|:--:|:--:|
| <img src="docs/img/login.png" width="180"> | <img src="docs/img/inicio.png" width="180"> | <img src="docs/img/arquivos.png" width="180"> | <img src="docs/img/notas.png" width="180"> |

| Agenda | Documentos | Frequência | Início (escuro) |
|:--:|:--:|:--:|:--:|
| <img src="docs/img/agenda.png" width="180"> | <img src="docs/img/perfil-documentos.png" width="180"> | <img src="docs/img/frequencia.png" width="180"> | <img src="docs/img/inicio-escuro.png" width="180"> |

## Como funciona

```
App (Expo / React Native)  ──HTTPS──▶  API (Node + Fastify)  ──▶  SIGAA
```

A API entra no SIGAA com os dados do aluno e devolve JSON para o app. O servidor nunca grava a senha. No celular fica só o token de sessão no cofre do aparelho, e a senha apenas se o aluno ligar "Salvar senha". Detalhes em [`docs/SEGURANCA.md`](docs/SEGURANCA.md).

Pensado para o campus: a turma inteira pode entrar ao mesmo tempo pelo mesmo Wi-Fi (não há limite por IP).

| Pasta | O quê |
|---|---|
| [`app/`](app/README.md) | app Expo SDK 58 / React Native 0.88 |
| [`api/`](api/README.md) | API Node 24 + Fastify 5, roda em Docker atrás do nginx |
| [`docs/`](docs) | segurança e como gerar o APK |

## Baixar

APK para Android na aba [**Releases**](https://github.com/JP-Redes/sigaa-ifc/releases) (versão atual: **v0.6.0**). Quem já tem a v0.3.0 ou mais nova instala por cima; versões anteriores precisam ser desinstaladas antes.

Cada tag `v*` gera e publica um APK assinado automaticamente (veja [`docs/APK.md`](docs/APK.md)).

## Aviso

Projeto pessoal e não oficial.
