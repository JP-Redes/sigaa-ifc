# API – SIGAA IFC

Node 22+, Fastify 5, cheerio. Faz login no SIGAA, lê portal, notas, turma virtual (frequência, AV1–AV3, postagens, professores) e baixa materiais com a sessão do aluno.

## Rotas
| Rota | Descrição |
|---|---|
| `POST /login` | `{usuario, senha}` → `{token}` (a senha não é guardada) |
| `GET /me` | aluno, turmas, tarefas e histórico de notas |
| `GET /detalhes` | por turma: frequência, avaliações, andamento, postagens e professores |
| `GET /arquivo?id=…&turma=…` | baixa um material da turma |
| `POST /logout` | encerra a sessão |
| `GET /health` | verificação de saúde |

Todas, menos `/login` e `/health`, exigem `Authorization: Bearer <token>`.

## Desenvolvimento
```bash
npm ci
npm test            # leitores (HTML de exemplo) e proteções (contra um SIGAA falso)
npm run dev
```
`npm run debug:html` salva o HTML do portal para ajustar os leitores (`SIGAA_USER`/`SIGAA_PASS`); o arquivo gerado tem dados pessoais e é ignorado pelo git.

## Variáveis de ambiente
| Variável | Padrão | Descrição |
|---|---|---|
| `SIGAA_BASE` | `https://sig.ifc.edu.br` | endereço do SIGAA (https obrigatório em produção) |
| `PORT` | `3000` | porta |
| `ALLOWED_USERS` | vazio | usuários liberados, separados por vírgula (vazio = qualquer aluno) |
| `MAX_SESSOES` | `300` | teto de sessões simultâneas |
| `TRUST_PROXY` | redes privadas | de quais proxies aceitar `X-Forwarded-For` |

## Deploy (Docker + nginx)
```bash
docker network create internal        # se ainda não existir; use a rede do seu nginx
docker compose up -d --build
```
O contêiner não publica porta: só o nginx (na mesma rede Docker) o alcança. Use [`deploy/nginx-api.conf.example`](deploy/nginx-api.conf.example) e [`deploy/api-proxy.inc`](deploy/api-proxy.inc) como base, e `deploy/atualizar-cloudflare-ips.sh` se estiver atrás da Cloudflare (IP real do cliente). Detalhes e checklist em [`../docs/SEGURANCA.md`](../docs/SEGURANCA.md).
