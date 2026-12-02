# Gerar o APK (Android) com o EAS Build

O Expo Go serve para desenvolver, não para distribuir. Para a turma, gere um APK com o EAS Build (a Expo compila na nuvem; você não precisa do Android Studio).

## 1. Uma vez só
1. Crie uma conta gratuita em <https://expo.dev>. O plano gratuito tem limite mensal de builds (confira no site).
2. Instale e entre:
   ```bash
   npm install -g eas-cli
   eas login
   ```
3. Dentro da pasta `app/`:
   ```bash
   npm ci
   eas init          # cria o projeto na Expo e grava o projectId no app.json
   ```
4. Em `app.json`, troque `me.jpdev.sigaaifc` (campos `android.package` e `ios.bundleIdentifier`) por um identificador seu, no formato `br.com.seudominio.sigaaifc`. Depois do primeiro build publicado, **não troque mais** (é a identidade do app).

## 2. Endereço da API (não vai no repositório)
O endereço é configurado como variável do EAS, e não no código:
```bash
eas env:create        # responda: nome EXPO_PUBLIC_API_URL, valor https://sua-api, visibilidade plaintext
```
Crie para os ambientes `preview` e `production`. O comando também aceita flags (`--name`, `--value`, `--environment`, `--visibility`); veja `eas env:create --help` na sua versão.
Lembrete: `EXPO_PUBLIC_*` fica embutido no app, então só coloque o endereço público da API.

## 3. Gerar o APK
```bash
eas build --platform android --profile preview
```
Leva alguns minutos (pode haver fila no plano gratuito). No fim o terminal mostra um link e um QR code com o `.apk`.

## 4. Instalar e compartilhar
- Abra o link no celular Android, baixe e instale (permita "instalar apps desconhecidos" para o navegador).
- Para a turma, compartilhe o link do build (a página da Expo permite baixar o APK).
- O Google Play Protect pode avisar que o app não vem da Play Store: é esperado em APK distribuído fora da loja.

## 5. Atualizar
Faça as mudanças, rode o mesmo comando de build e envie o novo link. O `autoIncrement` já aumenta o `versionCode`, então o celular aceita a instalação por cima.

## iPhone
Distribuir para iPhone exige conta Apple Developer paga. Sem ela, só Android.

## Antes de divulgar
- Faça login, troque o tema, abra um PDF e um vídeo no APK instalado (não no Expo Go).
- Leia [`SEGURANCA.md`](SEGURANCA.md): o aluno entrega a senha do SIGAA ao servidor de quem hospeda a API, e vale avisar a TI do IFC.
- O app segue com tema claro como padrão e a pessoa troca no Perfil (a escolha fica salva).
- Opcional, para mais segurança: verificação do certificado do servidor (certificate pinning), possível só em build próprio.
