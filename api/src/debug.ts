// Salva o HTML do portal para você ajustar os seletores em parse.ts.
// Uso: SIGAA_USER=... SIGAA_PASS=... npm run debug:html   (rode na sua máquina; o arquivo tem seus dados)
import { writeFileSync } from 'node:fs';
import { SigaaClient } from './sigaa.js';

const c = new SigaaClient();
await c.login(process.env.SIGAA_USER!, process.env.SIGAA_PASS!);
const portal = await c.portalDiscente();
writeFileSync('portal.html', portal);
writeFileSync('notas.html', await c.notasHtml(portal));
console.log('portal.html e notas.html salvos (não commite este arquivo)');
