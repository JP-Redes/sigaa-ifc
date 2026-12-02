# Segurança – SIGAA IFC (API + app)

## O que já está protegido

**Login e senhas**
- A senha só existe na memória durante o login no SIGAA: não é gravada, não vai para log e não fica na sessão.
- Entrada validada: `usuario` e `senha` precisam ser texto, com tamanho e caracteres plausíveis (objetos, listas e lixo são recusados com 400 antes de falar com o SIGAA).
- Anti-força-bruta: 5 senhas erradas bloqueiam aquele usuário por 15 min (de qualquer IP); 20 falhas bloqueiam o IP; no máximo 5 tentativas de login por minuto por IP; no máximo 5 logins simultâneos. Assim a API não serve de ferramenta para adivinhar senhas de outros alunos.
- Usuários ficam na memória só como HMAC com chave aleatória por processo.
- Opcional: `ALLOWED_USERS=ana,bia` libera só esses usuários (bom para a fase de testes com a turma).

**Sessões**
- Token aleatório de 256 bits, enviado só no cabeçalho `Authorization` (nunca na URL).
- Expira após 30 min sem uso e, no máximo, em 8 h. Máximo de 3 sessões por usuário e 300 no total (`MAX_SESSOES`). Logout apaga na hora.
- Cada rota tem limite por sessão (`/detalhes` 6/min, `/arquivo` 20/min, `/me` 30/min) e requisições simultâneas iguais compartilham a mesma busca.

**Contra abuso e falhas**
- Corpo máximo de 2 KB; leitura das respostas do SIGAA limitada a 5 MB (HTML) e 30 MB (arquivos); no máximo 3 downloads simultâneos.
- Só fala com `sig.ifc.edu.br` (inclusive nos redirecionamentos); cookies nunca vão para outro host.
- Arquivos: o `id` precisa casar com `^[A-Za-z0-9]{8,64}$` e a turma precisa ser do próprio aluno. A resposta sai sempre como `attachment`, com `nosniff` e CSP `sandbox`; HTML é recusado.
- Todas as respostas: `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, CSP restritiva, `Referrer-Policy: no-referrer`. Sem CORS (o app é nativo).
- Erros 5xx devolvem só "Erro interno"; detalhes ficam no log do servidor, que não grava corpo, query string, cabeçalhos nem senhas.
- Erro inesperado derruba o processo e o Docker sobe de novo com sessões limpas.

**Infraestrutura**
- Contêiner sem root, sistema de arquivos só leitura, sem capabilities, `no-new-privileges`, limites de memória/CPU/processos, logs rotacionados, sem porta publicada (só o nginx alcança a API).
- Build reprodutível (`npm ci` com lockfile, sem scripts de instalação), Node 24 LTS. `npm audit`: 0 vulnerabilidades.
- nginx: IP real do cliente vindo da Cloudflare (o cliente não consegue forjar `X-Forwarded-For`), limite de requisições por IP, só GET/POST, corpo de 4 KB, timeouts curtos, HSTS.

**App**
- Token no cofre do aparelho (`SecureStore`, só com aparelho desbloqueado, sem backup). Senha nunca é guardada e o campo é limpo após o login.
- A URL da API só é aceita com `https://` (HTTP só em desenvolvimento). Timeout nas chamadas, mensagens de erro do servidor limitadas.
- Links externos só abrem se forem `http(s)`. Arquivos baixados ficam no cache com prefixo próprio e são apagados no logout e após 1 h.
- Android: backup automático desligado.

## O que você precisa aplicar na VM

1. Copie para `<pasta do nginx>/conf.d/`: `api-proxy.inc` e o conf novo (`nginx-api.exemplo.com.conf`, mantendo suas linhas `ssl_*` se forem diferentes). Substitua o conf antigo do `api.exemplo.com`, para não ficar server duplicado.
2. Rode `sh deploy/atualizar-cloudflare-ips.sh <pasta do nginx>/conf.d/cloudflare-realip.inc` (gera `cloudflare-realip.inc` e recarrega o nginx). Repita a cada poucos meses (pode ir no cron).
3. Suba o backend: `docker compose up -d --build`.
4. Cloudflare: SSL/TLS em **Full (strict)**; ative "Always Use HTTPS". Se puder, crie uma regra de rate limiting em `/login` (por ex. 10 requisições/10 min por IP).
5. Oracle Cloud: se possível, na porta 443 libere só os IPs da Cloudflare (Security List ou `ufw`), para ninguém acessar o servidor pulando a Cloudflare.
6. Teste:
   - `curl -i https://api.exemplo.com/health` → deve trazer `cache-control: no-store` e `strict-transport-security`.
   - `curl -s -XPOST https://api.exemplo.com/login -H 'content-type: application/json' -d '{"usuario":1,"senha":2}'` → 400.
   - `curl -s -o /dev/null -w '%{http_code}\n' -XPUT https://api.exemplo.com/me` → 405.

## Riscos que continuam e decisões para publicar

- **Quem usa o app entrega a senha do SIGAA ao seu servidor.** É inevitável nesse desenho. Quem instalar precisa confiar em você: diga isso na tela de login/termo de uso, não guarde nada e não aumente o log. A alternativa mais segura é o app falar direto com o SIGAA no aparelho, sem servidor no meio; dá mais trabalho, mas elimina esse risco.
- **Autorização do IFC.** Antes de abrir para outras pessoas, vale avisar a TI/CTIC do IFC. O acesso automatizado ao SIGAA pode ser bloqueado e eles podem ter regras sobre isso. Os dados são de alunos (LGPD): colete o mínimo e deixe explícito o que é feito.
- **Expo Go não serve para distribuir.** Para a turma, gere um APK/AAB com EAS Build. No build próprio dá para acrescentar *certificate pinning*, que não funciona no Expo Go.
- **Sessões em memória:** reiniciar o contêiner desloga todos (é intencional). Uma única VM atende poucas dezenas de alunos; acima disso, o gargalo é a velocidade do SIGAA.
- **Monitoramento:** olhe `docker compose logs --tail 100` de vez em quando; muitas linhas 429/401 de um mesmo IP indicam tentativa de ataque.
- **Atualizações:** rode `npm audit` e reconstrua a imagem todo mês.
