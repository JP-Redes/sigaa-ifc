import { criarApp } from './app.js';

const app = await criarApp();

// Erros inesperados: registra e sai; o Docker (restart: unless-stopped) sobe de novo com sessões limpas.
process.on('uncaughtException', (e) => { app.log.fatal({ msg: 'uncaughtException', erro: e.message }); process.exit(1); });
process.on('unhandledRejection', (e) => { app.log.fatal({ msg: 'unhandledRejection', erro: String(e) }); process.exit(1); });
for (const sinal of ['SIGTERM', 'SIGINT'] as const) process.on(sinal, () => { app.close().finally(() => process.exit(0)); });

await app.listen({ host: '0.0.0.0', port: Number(process.env.PORT ?? 3000) });
