<p align="center"><img src="docs/img/banner.png" alt="SIGAA IFC: o SIGAA do IFC, redesenhado para o celular" width="100%"></p>

<h1 align="center">SIGAA IFC</h1>

<p align="center">
  <a href="https://github.com/JP-Redes/sigaa-ifc/releases/latest"><img alt="Última versão" src="https://img.shields.io/github/v/release/JP-Redes/sigaa-ifc?label=vers%C3%A3o&color=1F5B3A"></a>
  <a href="https://github.com/JP-Redes/sigaa-ifc/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/JP-Redes/sigaa-ifc/actions/workflows/ci.yml/badge.svg"></a>
  <img alt="Android" src="https://img.shields.io/badge/Android-APK-1F5B3A?logo=android&logoColor=white">
  <img alt="Expo SDK 58" src="https://img.shields.io/badge/Expo-SDK%2058-000020?logo=expo">
</p>

<p align="center">
  App de celular, não oficial, para o SIGAA do Instituto Federal Catarinense.<br>
  Aulas do dia, notas, frequência e materiais dos professores num app leve, pensado para consultar entre uma aula e outra.
</p>

<p align="center">
  <a href="https://github.com/JP-Redes/sigaa-ifc/releases/latest"><b>Baixar o APK</b></a> ·
  <a href="#telas">Ver as telas</a> ·
  <a href="docs/SEGURANCA.md">Segurança</a> ·
  <a href="#desenvolvimento">Desenvolvimento</a>
</p>

---

## Instalar

1. No celular Android, abra a [última Release](https://github.com/JP-Redes/sigaa-ifc/releases/latest) e baixe o arquivo `sigaa-ifc-vX.Y.Z.apk`.
2. Toque no arquivo baixado e permita a instalação pelo navegador, se o Android pedir.
3. Entre com o mesmo usuário e senha do SIGAA.

Daqui em diante o próprio app avisa quando sai uma versão nova e leva direto ao download. A atualização instala por cima, sem perder nada.

> Baixe só pelo link oficial das Releases. Um APK repassado por outras pessoas pode ter sido alterado.
> O Google Play Protect pode avisar que o app não vem da Play Store; é o esperado para apps distribuídos fora da loja.

## Recursos

| | |
|---|---|
| **Início** | Linha do tempo das aulas de hoje com a aula atual em destaque, próximas atividades com prazo, média de conclusão e o último aviso dos professores. Quando todas as matérias encerram, mostra o resumo do semestre: média, aprovações, presença e a nota de cada matéria. |
| **Turmas** | Lista do semestre com a presença de cada turma. Dentro da turma: aulas publicadas com o texto do professor, materiais para **abrir** ou **baixar** (PDF, vídeo, link), tarefas com prazo, notas, frequência e plano de ensino. Matérias que terminam antes das outras continuam na lista, em **Encerradas**. Semestres anteriores ficam disponíveis para consulta. |
| **Agenda** | Semana com as aulas, os prazos do SIGAA e marcações próprias (provas, trabalhos, lembretes), guardadas só no celular. |
| **Boletim** | Notas (AV1–AV3, unidades e semestres anteriores com a situação) e frequência por turma, com o mínimo de 75% marcado e o limite estimado de faltas. |
| **Perfil** | Progresso do curso, MC e IRA, emissão de **declaração de vínculo**, **atestado de frequência** e **comprovante de matrícula** em PDF, e tema escuro. |
| **Avisos** | Quando o SIGAA cai ou entra em manutenção, um mural no login e no Início avisa desde quando e a previsão de volta. O login fica travado até o SIGAA voltar, e quem já entrou continua vendo os últimos dados salvos. |
| **Atualizações** | Aviso de nova versão ao abrir o app, com as novidades e o botão para baixar. Depois de atualizar, o app mostra uma vez o que mudou; a qualquer momento, em Perfil → **Novidades desta versão**. |

Também: login com a opção **Salvar senha neste celular** (desligada por padrão, guardada no cofre do aparelho), tema claro e escuro, animações discretas que respeitam a opção **Remover animações** do Android, e um **modo demonstração** com dados fictícios.

## Telas

> Capturas do modo demonstração, com **dados fictícios**.

| Início | Turmas | Turma | Notas e frequência |
|:--:|:--:|:--:|:--:|
| <img src="docs/img/inicio.png" width="190" alt="Início"> | <img src="docs/img/turmas.png" width="190" alt="Lista de turmas"> | <img src="docs/img/turma.png" width="190" alt="Aulas de uma turma"> | <img src="docs/img/turma-notas.png" width="190" alt="Notas e frequência da turma"> |

| Boletim | Frequência | Agenda | Perfil |
|:--:|:--:|:--:|:--:|
| <img src="docs/img/boletim.png" width="190" alt="Boletim"> | <img src="docs/img/frequencia.png" width="190" alt="Frequência"> | <img src="docs/img/agenda.png" width="190" alt="Agenda"> | <img src="docs/img/perfil.png" width="190" alt="Perfil"> |

| Login | Nova versão | Início (escuro) | Boletim (escuro) |
|:--:|:--:|:--:|:--:|
| <img src="docs/img/login.png" width="190" alt="Login"> | <img src="docs/img/atualizacao.png" width="190" alt="Aviso de nova versão"> | <img src="docs/img/inicio-escuro.png" width="190" alt="Início no tema escuro"> | <img src="docs/img/boletim-escuro.png" width="190" alt="Boletim no tema escuro"> |

## Como funciona

```
App (Expo / React Native)  ──HTTPS──▶  API (Node + Fastify)  ──▶  SIGAA
```

O app conversa com uma API própria, que entra no SIGAA em nome do aluno, lê as páginas e devolve só os dados em JSON.

- **Senha:** o servidor nunca grava a senha. No celular fica apenas o token de sessão, no cofre do aparelho, e a senha só se o aluno ligar **Salvar senha**.
- **Uso no campus:** a turma inteira pode entrar ao mesmo tempo pelo mesmo Wi-Fi. Os limites de uso são por aluno, não por IP, e o servidor divide as vagas de forma justa quando o SIGAA fica lento.
- **Documentos:** relatórios do SIGAA são limpos no servidor e gerados em PDF no próprio celular, sem scripts nem acesso à rede.

Detalhes em [`docs/SEGURANCA.md`](docs/SEGURANCA.md). Para relatar uma falha, veja [`SECURITY.md`](SECURITY.md).

| Pasta | Conteúdo |
|---|---|
| [`app/`](app/README.md) | App Expo SDK 58, React Native 0.88, TypeScript |
| [`api/`](api/README.md) | API Node 24 + Fastify 5, em Docker atrás do nginx |
| [`docs/`](docs) | Segurança, geração do APK e imagens |
| [`design/`](design) | Telas de referência do visual |

## Desenvolvimento

```bash
# API
cd api && npm ci && npm run dev        # testes: npm test

# App (sem EXPO_PUBLIC_API_URL ele abre em modo demonstração)
cd app && npm ci && npx expo start     # tipos: npm run typecheck
```

Variáveis, rotas e deploy estão em [`api/README.md`](api/README.md) e [`app/README.md`](app/README.md).

### Publicar uma versão

Cada tag `v*` compila, assina e publica o APK na Release, junto com o `versao.json` que o app usa para avisar da atualização. As linhas que começam com `- ` na mensagem da tag aparecem como novidades no aviso:

```bash
git tag -a v0.7.0 -m "Versão 0.7.0" -m "- Visual novo, mais leve" -m "- Aviso quando houver atualização"
git push origin v0.7.0
```

Passo a passo, incluindo a chave de assinatura, em [`docs/APK.md`](docs/APK.md).

## Design

O visual foi desenhado no [Sleek](https://sleek.design) a partir de uma direção de "caderno de campo": papel claro, tinta verde-escura e o verde da instituição usado só no que pede atenção. O âmbar marca prazos e o vermelho, frequência em risco. A tipografia é a [Manrope](https://fonts.google.com/specimen/Manrope) e os ícones são do [Phosphor](https://phosphoricons.com). As telas de referência estão em [`design/sleek/`](design/sleek).

## Sobre

Projeto pessoal, idealizado por mim e construído em conversa com o [Claude](https://claude.ai), do design à API. Nasceu como estudo e curiosidade.

**Não é um produto oficial do IFC** e não tem vínculo com a instituição nem com os desenvolvedores do SIGAA. O app só mostra o que o próprio aluno já vê no portal.
