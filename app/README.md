# App – SIGAA IFC

Expo SDK 58 · React Native 0.88 · TypeScript.

```bash
npm ci
cp .env.example .env      # EXPO_PUBLIC_API_URL=https://sua-api (https obrigatório)
npx expo start            # abra no Expo Go (mesmo SDK) ou use um build
npm run typecheck
```
Sem `EXPO_PUBLIC_API_URL`, roda em modo demonstração com dados fictícios.

- **Logo:** `src/assets/logo-ifc.png` é provisória (veja `src/assets/LEIA-ME.txt`).
- **Ícone do app:** `assets/icon.svg` é a fonte; `icon.png` e `adaptive-icon.png` são exportações 1024×1024.
- **APK/AAB:** veja [`../docs/APK.md`](../docs/APK.md).
- Tudo que começa com `EXPO_PUBLIC_` vai embutido no app e é público: nunca coloque segredos nesse arquivo.
