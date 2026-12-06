# Gerar o APK (Android)

O APK oficial é compilado pelo **GitHub Actions** (workflow [`android-apk.yml`](../.github/workflows/android-apk.yml)): ao publicar uma tag `v*`, ele gera o APK e anexa na Release. Também dá para rodar à mão na aba **Actions → Compilar APK → Run workflow** (o APK fica nos artefatos da execução).

O Expo Go serve para desenvolver, não para distribuir.

## 1. Chave de assinatura (uma vez só)

Todo APK precisa ser assinado. O Android só aceita uma atualização por cima do app instalado se ela vier **assinada com a mesma chave**, e é isso que impede alguém de distribuir um "SIGAA IFC" falso que instala por cima do verdadeiro.

> Por padrão, o `expo prebuild` assina o release com a chave de debug do modelo do Expo, que é **pública** (igual em todos os projetos, senha `android`). No GitHub Actions, o workflow primeiro testa a chave (alias, senha e uma assinatura de teste, em segundos), compila e então assina o APK com o `apksigner` usando a chave do projeto. Ele **falha** se a chave não estiver configurada e confere a assinatura antes de publicar. Para builds locais, o plugin [`app/plugins/assinatura-android.js`](../app/plugins/assinatura-android.js) faz o Gradle usar a chave indicada por `ANDROID_KEYSTORE_PATH`.

Na sua máquina (precisa do Java; o `keytool` vem junto):

```bash
keytool -genkeypair -v -storetype PKCS12 -keystore sigaa-ifc.keystore \
  -alias sigaa-ifc -keyalg RSA -keysize 4096 -validity 10000
```

Use uma senha forte. No formato PKCS12 a senha da chave é a mesma do arquivo.

Cadastre os secrets do repositório (Settings → Secrets and variables → Actions → *New repository secret*), ou pelo `gh`:

```bash
base64 -w0 sigaa-ifc.keystore | gh secret set ANDROID_KEYSTORE_BASE64   # no macOS: base64 -i sigaa-ifc.keystore
gh secret set ANDROID_KEYSTORE_PASSWORD      # cola a senha
gh secret set ANDROID_KEY_ALIAS --body sigaa-ifc
```

`ANDROID_KEY_ALIAS` e `ANDROID_KEY_PASSWORD` são opcionais: se a keystore tiver uma chave só, o workflow descobre o alias sozinho (e ignora espaços ou quebras de linha coladas por engano), e a senha da chave é a mesma do arquivo.

**Guarde o `sigaa-ifc.keystore` e a senha num lugar seguro fora do repositório** (gerenciador de senhas, pendrive). Se perder a chave, nenhum APK novo instala por cima: todo mundo vai precisar desinstalar e instalar de novo. Nunca faça commit dela (o `.gitignore` já ignora `*.keystore`, `*.jks` e `*.b64`).

### Quem instalou uma versão antiga
As versões até a v0.2.2 saíram com a chave de debug. Como a chave mudou, o primeiro APK assinado com a chave do projeto **não instala por cima**: peça para a turma **desinstalar a versão antiga uma vez** e instalar a nova. Depois disso as atualizações instalam por cima normalmente.

## 2. Endereço da API (não vai no código)

Em Settings → Secrets and variables → Actions → aba **Variables**, crie a variável `API_URL` com o endereço público da API (`https://...`). Ela vira `EXPO_PUBLIC_API_URL` e fica embutida no app, então coloque só o endereço público.

## 3. Gerar uma versão

1. Atualize `version` em [`app/app.json`](../app/app.json) (é o número que aparece para o aluno).
2. Crie e envie a tag. Use tag **anotada**: as linhas que começam com `- ` viram as novidades mostradas no aviso de atualização do app (até 4):
   ```bash
   git tag -a v0.7.0 -m "Versão 0.7.0" -m "- Visual novo, mais leve" -m "- Aviso quando houver atualização"
   git push origin v0.7.0
   ```
3. O workflow compila, confere a assinatura e publica na Release da tag o `.apk` e o `versao.json`.

### Aviso de atualização no app
O `versao.json` (`{ "versao", "apk", "notas" }`) é o que o app consulta para avisar que há versão nova. Ele lê
`https://github.com/<repo>/releases/latest/download/versao.json` ao abrir e ao voltar para a tela (no máximo a cada 6 h),
sem usar a API do GitHub, que limita 60 consultas por hora por IP (no Wi-Fi do campus todos saem pelo mesmo IP).
Se a versão publicada for maior que a do app, aparece a folha **"Nova versão disponível"** com **Baixar atualização**
(abre o APK no navegador) e **Agora não** (esconde aquela versão por um dia). No Perfil, **Procurar atualização** verifica na hora.
Só links das Releases do próprio repositório são abertos. Releases antigas sem `versao.json` também são reconhecidas pelo número da tag.
Para usar um fork, defina `EXPO_PUBLIC_REPO=usuario/repo` no build.

O `versionCode` (número interno que o Android usa para aceitar a atualização) é o número da execução do workflow, então cada APK novo é sempre maior que o anterior.

## 4. Instalar e compartilhar
- Mande o link da Release. No celular: baixar e instalar (permitir "instalar apps desconhecidos" para o navegador).
- O Google Play Protect pode avisar que o app não vem da Play Store: é esperado em APK distribuído fora da loja.
- **Divulgue só o link da Release oficial.** APK repassado de mão em mão (WhatsApp, Drive de terceiros) pode ter sido trocado.

## iPhone
Distribuir para iPhone exige conta Apple Developer paga. Sem ela, só Android.

## Alternativa: EAS Build (nuvem da Expo)
Também funciona com `eas build --platform android --profile preview` (configuração em [`app/eas.json`](../app/eas.json)). O EAS gera e guarda a própria chave de assinatura, que é **diferente** da usada pelo GitHub Actions: escolha um dos dois caminhos e mantenha, senão as versões não instalam uma por cima da outra.

## Antes de divulgar
- Faça login, troque o tema, abra um PDF e um vídeo no APK instalado (não no Expo Go).
- Leia [`SEGURANCA.md`](SEGURANCA.md): o aluno entrega a senha do SIGAA ao servidor de quem hospeda a API, e vale avisar a TI do IFC.
- Opcional, para mais segurança: verificação do certificado do servidor (certificate pinning), possível só em build próprio.
