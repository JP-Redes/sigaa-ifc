# API – SIGAA IFC

Node 24 (mínimo 22), Fastify 5, cheerio, TypeScript 7. Faz login no SIGAA, lê portal, notas, turma virtual (frequência, AV1–AV3, postagens, professores) e baixa materiais com a sessão do aluno.

## Rotas
| Rota | Descrição |
|---|---|
| `POST /login` | `{usuario, senha}` → `{token}` (a senha não é guardada) |
| `GET /me` | aluno (com `foto`), turmas, tarefas e histórico de notas |
| `GET /detalhes` | por turma: frequência, avaliações, andamento, postagens (tópicos com o texto do professor, materiais e tarefas com prazo) e professores. `?semestre=2026.1` faz o mesmo com as turmas de um semestre anterior; `?novo=1` ignora o cache |
| `GET /semestres` | semestre atual e as turmas de cada semestre (página "Ver turmas anteriores"), com as notas do histórico; ids de turmas antigas valem em `/turma` e `/arquivo` |
| `GET /turma?id=…&secoes=…` | conteúdo da turma sob demanda, em cache de 10 min: `participantes` (docentes e colegas com foto, curso, matrícula e e-mail), `plano` (metodologia, atendimento, cronograma, avaliações, referências), `avaliacoes` (datas), `noticias`, `tarefas`, `programa` (ementa, objetivos e conteúdo). Padrão: `participantes,plano`; pedir só o necessário é mais rápido (cada seção é uma ida ao SIGAA) |
| `GET /foto?id=…&key=…` | foto de perfil em miniatura (160×160 JPEG, ~6 KB; o original do SIGAA tem ~700 KB), vinda dos campos `foto` de `/me` e `/turma`; cache no servidor e `cache-control: private, max-age=86400` |
| `GET /perfil` | "Meus Dados Pessoais" em seções (CPF, RG e similares saem mascarados, só os 2 últimos dígitos). O app não usa mais esta rota |
| `GET /documento?tipo=vinculo\|frequencia` | Declaração de Vínculo e Atestado de Frequência em PDF (repassado do SIGAA) |
| `GET /documento?tipo=comprovante` | Comprovante de Matrícula como `{html}` limpo (sem scripts nem links), para o app imprimir em PDF no aparelho. O Histórico Escolar o IFC bloqueia para alunos |
| `GET /arquivo?id=…&turma=…` | baixa um material da turma |
| `POST /logout` | encerra a sessão |
| `GET /health` | verificação de saúde |
| `GET /status` | se o SIGAA está no ar (`no-ar`, `fora`, `desconhecido`, desde quando), se o login está travado e os avisos do mural. Público: o app consulta antes do login |

Todas, menos `/login`, `/health` e `/status`, exigem `Authorization: Bearer <token>`.

## Desenvolvimento
```bash
npm ci
npm test            # leitores (HTML de exemplo) e proteções (contra um SIGAA falso)
npm run dev
```
`npm run debug:html` salva `portal.html`, `notas.html` e `turma.html` (a primeira turma, ou a de `SIGAA_TURMA`) para ajustar os leitores, e mostra os tópicos lidos. Usa `SIGAA_USER`/`SIGAA_PASS`. Os arquivos têm dados pessoais e são ignorados pelo git: **nunca faça commit deles**.

## Limites de login
Pensados para o Wi-Fi do campus, onde todos saem pelo mesmo IP: **não há limite de taxa por IP**. 5 senhas erradas bloqueiam aquele usuário por 15 min, e cada usuário tem um login por vez (tentativas em paralelo não furam o limite). Até `MAX_LOGINS` logins conversam com o SIGAA ao mesmo tempo, no máximo `MAX_LOGINS_POR_IP` vindos do mesmo IP (folgado: um IP sozinho não segura todas as vagas, e uma turma inteira entrando junta só espera alguns segundos). Quem chega com tudo cheio espera numa fila justa (até 10 s) em vez de receber "Servidor ocupado" na hora; cada login inteiro desiste depois de 12 s.

## Limites de uso
- Por **usuário** (somando as sessões dele; entrar de novo não zera): `/me` 30/min, `/detalhes` 6/min, `/turma` 20/min, `/foto` 120/min, `/arquivo` 20/min, `/documento` 6/min.
- Downloads (`/arquivo`, `/documento`): até `MAX_DOWNLOADS` ao mesmo tempo no servidor, **1 por usuário**, com fila justa (até 20 s). O material é repassado ao app enquanto chega do SIGAA (não fica inteiro na memória).
- Logout, sessão expulsa por um novo login ou expirada: o que ela ainda estava fazendo no SIGAA é cancelado. O mesmo quando o app desiste de uma requisição.

## Variáveis de ambiente
| Variável | Padrão | Descrição |
|---|---|---|
| `SIGAA_BASE` | `https://sig.ifc.edu.br` | endereço do SIGAA (https obrigatório em produção) |
| `PORT` | `3000` | porta |
| `ALLOWED_USERS` | vazio | usuários liberados, separados por vírgula (vazio = qualquer aluno) |
| `MAX_SESSOES` | `300` | teto de sessões simultâneas |
| `MAX_LOGINS` | `20` | logins em andamento ao mesmo tempo |
| `MAX_LOGINS_POR_IP` | `10` | logins em andamento ao mesmo tempo vindos de um mesmo IP |
| `MAX_DOWNLOADS` | `10` | downloads (materiais e documentos) ao mesmo tempo |
| `AVISO_ARQUIVO` | (vazio) | arquivo JSON com o aviso do mural; no Docker, `/config/aviso.json` (pasta `api/aviso/`) |
| `VIGIA_SIGAA` | (ligado) | `0` desliga o vigia que consulta o SIGAA a cada minuto |
| `TRUST_PROXY` | redes privadas | de quais proxies aceitar `X-Forwarded-For` |

## SIGAA fora do ar e aviso de manutenção
A API consulta a tela de login do SIGAA a cada minuto. Depois de 2 falhas seguidas, marca o SIGAA como fora: `/status` avisa o app, o login responde 503 na hora e nenhuma rota tenta falar com o SIGAA até ele voltar (o primeiro sucesso libera tudo).

Para uma manutenção anunciada, crie `api/aviso/aviso.json` no servidor, a partir de [`deploy/aviso.example.json`](deploy/aviso.example.json). Vale na hora, sem reiniciar:

- `titulo`, `texto` e `previsao` aparecem no mural do app (no login e no Início);
- antes do `inicio` o aviso aparece como manutenção programada; depois do `fim` some sozinho;
- `bloquearLogin: true` trava o login entre o `inicio` e o `fim`, mesmo que o SIGAA ainda responda;
- quando o vigia vê o SIGAA voltar depois do `inicio`, o aviso some sozinho e o login libera, sem esperar o `fim` nem apagar o arquivo. Se o SIGAA cair de novo, o app mostra o aviso genérico de SIGAA fora do ar, não o antigo. `"liberarQuandoVoltar": false` desliga isso (o aviso só sai no `fim`).

O vigia só sabe da queda que viu: se a API reiniciar com o SIGAA já de volta, o aviso fica até o `fim` ou até o arquivo ser apagado. Por isso vale pôr um `fim` com folga.

Para tirar o aviso antes, apague o arquivo.

## Deploy (Docker + nginx)
```bash
docker network create internal        # se ainda não existir; use a rede do seu nginx
docker compose up -d --build
```
O contêiner não publica porta: só o nginx (na mesma rede Docker) o alcança. Use [`deploy/nginx-api.conf.example`](deploy/nginx-api.conf.example) e [`deploy/api-proxy.inc`](deploy/api-proxy.inc) como base, e `deploy/atualizar-cloudflare-ips.sh` se estiver atrás da Cloudflare (IP real do cliente). Detalhes e checklist em [`../docs/SEGURANCA.md`](../docs/SEGURANCA.md).
