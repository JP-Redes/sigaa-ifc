# Segurança – SIGAA IFC (API + app)

## O que já está protegido

**Login e senhas**
- A senha só existe na memória durante o login no SIGAA: não é gravada, não vai para log e não fica na sessão.
- Entrada validada: `usuario` e `senha` precisam ser texto, com tamanho e caracteres plausíveis (objetos, listas e lixo são recusados com 400 antes de falar com o SIGAA).
- Anti-força-bruta: 5 senhas erradas bloqueiam aquele usuário por 15 min (de qualquer IP); 50 falhas bloqueiam o IP; no máximo 30 tentativas de login por minuto por IP; no máximo 5 logins simultâneos. Assim a API não serve de ferramenta para adivinhar senhas de outros alunos. Os limites por IP são folgados de propósito: no Wi-Fi do campus a turma inteira sai pelo mesmo IP público (ajuste com `MAX_LOGINS_IP` e `MAX_FALHAS_IP`).
- Quando o SIGAA encerra a sessão dele, a sessão da API é apagada na hora (não fica uma sessão morta na memória).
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
- Cópia dos últimos dados (para o app abrir na hora) fica na pasta privada do app, é apagada no logout e ignorada se outro usuário entrar no aparelho.
- APK assinado com a chave do projeto (secrets do GitHub), nunca com a chave de debug pública do Expo: o workflow confere a assinatura antes de publicar. Veja [`APK.md`](APK.md).
- Android: backup automático desligado.
