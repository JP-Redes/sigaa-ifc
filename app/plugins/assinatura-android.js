// Plugin do Expo: assina o APK de release com a chave do projeto (e não com a chave de debug pública do modelo).
//
// O `expo prebuild` gera o android/app/build.gradle assinando o release com android/app/debug.keystore, que é igual
// em todos os projetos Expo (senha "android"). Com essa chave, qualquer pessoa poderia gerar um APK falso com o mesmo
// pacote e ele instalaria por cima do app verdadeiro. Aqui o release passa a usar a keystore indicada por variáveis de
// ambiente (ver docs/APK.md). Sem elas (build local de teste), continua com a chave de debug.
//
// Também permite definir o versionCode pela variável ANDROID_VERSION_CODE (o workflow usa o número da execução),
// para cada APK novo ser aceito por cima do anterior.
const { withAppBuildGradle } = require('expo/config-plugins');

const RELEASE_SIGNING = `
        release {
            if (System.getenv('ANDROID_KEYSTORE_PATH')) {
                storeFile file(System.getenv('ANDROID_KEYSTORE_PATH'))
                storePassword System.getenv('ANDROID_KEYSTORE_PASSWORD')
                keyAlias System.getenv('ANDROID_KEY_ALIAS')
                keyPassword System.getenv('ANDROID_KEY_PASSWORD') ?: System.getenv('ANDROID_KEYSTORE_PASSWORD')
            }
        }`;

function trocar(texto, re, novo, oque) {
  if (!re.test(texto)) throw new Error(`assinatura-android: não achei ${oque} no build.gradle (o modelo do Expo mudou?)`);
  return texto.replace(re, novo);
}

module.exports = function assinaturaAndroid(config) {
  return withAppBuildGradle(config, (cfg) => {
    let g = cfg.modResults.contents;
    if (g.includes("System.getenv('ANDROID_KEYSTORE_PATH')")) return cfg; // já aplicado

    // 1) bloco signingConfigs.release, logo depois do debug
    g = trocar(g, /(signingConfigs\s*\{\s*debug\s*\{[^}]*\})/, `$1${RELEASE_SIGNING}`, 'signingConfigs { debug { … } }');

    // 2) buildTypes.release usa a chave do projeto quando ela foi informada
    g = trocar(
      g,
      /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/,
      "$1signingConfig System.getenv('ANDROID_KEYSTORE_PATH') ? signingConfigs.release : signingConfigs.debug",
      'buildTypes { release { signingConfig … } }',
    );

    // 3) versionCode configurável
    g = trocar(g, /versionCode\s+(\d+)/, "versionCode((System.getenv('ANDROID_VERSION_CODE') ?: '$1') as Integer)", 'versionCode');

    cfg.modResults.contents = g;
    return cfg;
  });
};
