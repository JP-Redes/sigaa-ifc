// Salva o HTML do portal para você ajustar os seletores em parse.ts.
// Uso: SIGAA_USER=... SIGAA_PASS=... npm run debug:html   (rode na sua máquina; o arquivo tem seus dados)
import { writeFileSync } from 'node:fs';
import { parseConteudoTurma, parsePortal } from './parse.js';
import { SigaaClient } from './sigaa.js';

const c = new SigaaClient();
await c.login(process.env.SIGAA_USER!, process.env.SIGAA_PASS!);
const portal = await c.portalDiscente();
writeFileSync('portal.html', portal);
writeFileSync('notas.html', await c.notasHtml(portal));
// página inicial da primeira turma (ou da turma em SIGAA_TURMA): tópicos, textos do professor e materiais
const turmas = parsePortal(portal).turmas;
const turma = turmas.find((t) => t.id === process.env.SIGAA_TURMA) ?? turmas[0];
if (turma) {
  const ava = await c.abrirTurma(await c.portalDiscente(), turma.id);
  writeFileSync('turma.html', ava);
  for (const t of parseConteudoTurma(ava)) console.log(`\n## ${t.titulo} (${t.inicio})\n${t.descricao ?? '(sem texto)'}\n${t.itens.map((i) => `  [${i.tipo}] ${i.titulo}`).join('\n')}`);
}
console.log('\nportal.html, notas.html e turma.html salvos (têm seus dados: não commite)');
