# Segurança – SIGAA IFC (API + app)

## O que já está protegido

**Login e senhas**
- No servidor, a senha só existe na memória durante o login no SIGAA: não é gravada, não vai para log e não fica na sessão. (No celular, só se o aluno ligar "Salvar senha"; veja **App** abaixo.)
- Entrada validada: `usuario` e `senha` precisam ser texto, com tamanho e caracteres plausíveis (objetos, listas e lixo são recusados com 400 antes de falar com o SIGAA).
- Anti-força-bruta: 5 senhas erradas bloqueiam aquele usuário por 15 min (de qualquer IP). Cada usuário tem **um login por vez**, então tentativas em paralelo não passam das 5.
- Vagas de login: no máximo 20 logins conversando com o SIGAA ao mesmo tempo (`MAX_LOGINS`), até 10 do mesmo IP (`MAX_LOGINS_POR_IP`). Quem chega com tudo cheio espera numa fila justa (até 10 s) e cada login desiste em 12 s, então um cliente sozinho não consegue tirar o login de todo mundo. **Não há limite de taxa por IP**, de propósito: no Wi-Fi do campus a turma inteira sai pelo mesmo IP público. O custo é que alguém pode testar até 4 senhas em cada um de muitos usuários diferentes sem ser barrado pelo IP.
- Quando o SIGAA encerra a sessão dele, a sessão da API é apagada na hora (não fica uma sessão morta na memória).
- Usuários ficam na memória só como HMAC com chave aleatória por processo.
- Opcional: `ALLOWED_USERS=ana,bia` libera só esses usuários (bom para a fase de testes com a turma).

**Sessões**
- Token aleatório de 256 bits, enviado só no cabeçalho `Authorization` (nunca na URL).
- Expira após 30 min sem uso e, no máximo, em 8 h. Máximo de 3 sessões por usuário e 300 no total (`MAX_SESSOES`). Logout apaga na hora.
- Cada rota tem limite **por usuário** (somando as sessões dele: entrar de novo não zera; `/detalhes` 6/min, `/arquivo` 20/min, `/me` 30/min) e requisições simultâneas iguais compartilham a mesma busca. A fila de cada sessão tem tamanho máximo.
- Logout, sessão expulsa por um novo login ou expirada: o que ela ainda estava fazendo no SIGAA é cancelado na hora. Requisição que o app abandonou também.

**Contra abuso e falhas**
- Corpo máximo de 2 KB; leitura das respostas do SIGAA limitada a 5 MB (HTML) e 30 MB (arquivos, repassados ao app enquanto chegam). Downloads: até 10 ao mesmo tempo (`MAX_DOWNLOADS`), **1 por usuário**, com fila justa: um aluno não segura as vagas de todos.
- Páginas da turma virtual (escritas por professores, até 5 MB) são lidas em tempo linear e com limite de tópicos e materiais: uma página enorme não trava o servidor.
- Comprovante (HTML que o app imprime em PDF): as folhas de estilo do SIGAA são descartadas e trocadas por uma fixa, só sobram estilos de atributo filtrados, e o documento leva uma CSP que proíbe script e rede (o app acrescenta a mesma CSP antes de imprimir).
- Só fala com `sig.ifc.edu.br` (inclusive nos redirecionamentos); cookies nunca vão para outro host.
- Arquivos: o `id` precisa casar com `^[A-Za-z0-9]{8,64}$` e a turma precisa ser do próprio aluno. A resposta sai sempre como `attachment`, com `nosniff` e CSP `sandbox`; HTML é recusado.
- Todas as respostas: `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, CSP restritiva, `Referrer-Policy: no-referrer`. Sem CORS (o app é nativo).
- Erros 5xx devolvem só "Erro interno"; detalhes ficam no log do servidor, que não grava corpo, query string, cabeçalhos nem senhas.
- Erro inesperado derruba o processo e o Docker sobe de novo com sessões limpas.

**Infraestrutura**
- Contêiner sem root, sistema de arquivos só leitura, sem capabilities, `no-new-privileges`, limites de memória/CPU/processos, logs rotacionados, sem porta publicada (só o nginx alcança a API).
- Build reprodutível (`npm ci` com lockfile, sem scripts de instalação), Node 24 LTS. `npm audit`: 0 vulnerabilidades.
- nginx: IP real do cliente vindo da Cloudflare (o cliente não consegue forjar `X-Forwarded-For`), só GET/POST, corpo de 4 KB, timeouts curtos, HSTS. Sem limite de taxa por IP (ver acima); só um teto folgado de conexões simultâneas por IP (`limit_conn`), que uma turma inteira no mesmo Wi-Fi não atinge.

**App**
- Token no cofre do aparelho (`SecureStore`, só com aparelho desbloqueado, sem backup). O campo de senha é limpo após o login.
- **"Salvar senha neste celular"** (desligado por padrão): se o aluno ligar, usuário e senha vão para o mesmo cofre (Android Keystore / Keychain, `WHEN_UNLOCKED_THIS_DEVICE_ONLY`, sem backup) e nunca saem do aparelho. Só é gravada depois de o SIGAA aceitar a senha; desligar a chave apaga na hora. Sair da conta não apaga (é para entrar de novo sem digitar). Risco aceito: quem desbloquear o celular pode entrar no app.
- A URL da API só é aceita com `https://` (HTTP só em desenvolvimento). Timeout nas chamadas, mensagens de erro do servidor limitadas.
- Links externos só abrem se forem `http(s)`. Arquivos baixados e documentos gerados (inclusive o comprovante) ficam no cache com prefixo próprio e são apagados no logout e após 1 h.
- Sessão encerrada (logout ou expirada, em qualquer tela): o app volta ao login e apaga da memória os dados da conta; resposta atrasada da sessão anterior é ignorada.
- Cópia dos últimos dados (para o app abrir na hora) fica na pasta privada do app, é apagada no logout e ignorada se outro usuário entrar no aparelho.
- APK assinado com a chave do projeto (secrets do GitHub), nunca com a chave de debug pública do Expo: o workflow confere a assinatura antes de publicar. Veja [`APK.md`](APK.md).
- Android: backup automático desligado.
