# App – SIGAA IFC

Expo SDK 58 · React Native 0.88 · React 19.3 · TypeScript 6.0.

```bash
npm ci
cp .env.example .env      # EXPO_PUBLIC_API_URL=https://sua-api (https obrigatório)
npx expo start            # abra no Expo Go (mesmo SDK) ou use um build
npm run typecheck
npx tsx --test src/data/agendaLogica.test.ts
```
Sem `EXPO_PUBLIC_API_URL`, roda em modo demonstração com dados fictícios.

- **Versões:** TypeScript, React e módulos nativos (como `react-native-svg`) seguem o que o Expo 58 exige. Confira com `npx expo install --check` antes de atualizar.
- **Tipos:** `src/data/types.ts` precisa casar com `api/src/types.ts` (a CI confere).
- **Animações:** `src/components/anim.tsx` (`Entrada`, `Toque`, `BarraAnimada`…), só com a `Animated` do React Native; respeitam "Remover animações" do sistema.
- **Salvar senha:** `lerCredenciais`/`salvarCredenciais`/`esquecerCredenciais` em `src/data/api.ts`, no `SecureStore`.
- **Versão do app:** atualize `version` em `app.json` e `package.json`; o APK sai com o número da tag.

- **Logo:** `src/assets/logo-ifc.png` é provisória (veja `src/assets/LEIA-ME.txt`).
- **Ícone do app:** os `.svg` em `assets/` são a fonte; `icon.png`, `adaptive-icon.png` (primeiro plano do ícone adaptativo) e `monochrome-icon.png` (ícone temático do Android 13+) são exportações 1024×1024.
- **Visual:** cores e fontes em `src/theme.ts` (tema claro e escuro, Manrope); peças comuns em `src/components/ui.tsx`; ícones Phosphor em `src/components/Icons.tsx`.
- **Aviso de atualização:** `src/data/atualizacao.ts` lê o `versao.json` da última Release (veja [`../docs/APK.md`](../docs/APK.md)).
- **APK/AAB:** veja [`../docs/APK.md`](../docs/APK.md).
- Tudo que começa com `EXPO_PUBLIC_` vai embutido no app e é público: nunca coloque segredos nesse arquivo.
