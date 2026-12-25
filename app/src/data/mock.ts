import { Dados, DetalheTurma } from './types';

const L = 'Laboratório 35';
export const mock: Dados = {
  aluno: {
    nome: 'Maria Souza Lima',
    matricula: '2024000001',
    curso: 'Redes de Computadores',
    campus: 'Campus Sombrio',
    nivel: 'Graduação',
    status: 'Ativo',
    entrada: '2025.1',
    mc: '8,3912',
    ira: '8,3912',
    semestre: '2026.2',
    integralizado: '51',
    chPendente: '1080',
  },
  turmas: [
    { id: 'iot', nome: 'Fundamentos da Internet das Coisas – IoT', codigo: '2N1234', dias: 'Seg noite', diaSemana: 'Seg', local: L, periodo: '03/08 – 18/12', cor: '#0E7C86' },
    { id: 'cab', nome: 'Cabeamento Estruturado', codigo: '3N1234 · 7N12', dias: 'Ter e Sáb noite', diaSemana: 'Ter', local: L, periodo: '03/08 – 18/12', cor: '#17713D', notas: { u1: '9,1', u2: '', rec: '', resultado: '', faltas: '0', situacao: '' } },
    { id: 'red', nome: 'Serviços de Redes', codigo: '4N1234', dias: 'Qua noite', diaSemana: 'Qua', local: L, periodo: '03/08 – 18/12', cor: '#12301F' },
    { id: 'scr', nome: 'Programação de Scripts', codigo: '5N1234', dias: 'Qui noite', diaSemana: 'Qui', local: L, periodo: '03/08 – 11/12', cor: '#8A5A00', aviso: { data: '12/11', texto: 'Novo Tópico de Aula: Não Haverá Aula' } },
    { id: 'web', nome: 'Desenvolvimento Web I', codigo: '6N1234', dias: 'Sex noite', diaSemana: 'Sex', local: L, periodo: '03/08 – 18/12', cor: '#4B3FA0' },
  ],
  tarefas: [
    { id: 't1', turmaId: 'iot', turma: 'Fundamentos da Internet das Coisas – IoT', tipo: 'Tarefa', nome: 'Enviar Arquivo', prazo: '30/11 23:59' },
    { id: 't2', turmaId: 'cab', turma: 'Cabeamento Estruturado', tipo: 'Tarefa', nome: 'Envio do trabalho Final', prazo: '30/11 23:59' },
    { id: 't3', turmaId: 'cab', turma: 'Cabeamento Estruturado', tipo: 'Avaliação', nome: 'Apresentação - Trabalho Final', prazo: '01/12' },
    { id: 't4', turmaId: 'scr', turma: 'Programação de Scripts', tipo: 'Avaliação', nome: 'Avaliação 03', prazo: '03/12' },
    { id: 't5', turmaId: 'web', turma: 'Desenvolvimento Web I', tipo: 'Avaliação', nome: 'Avaliação 02', prazo: '04/12' },
  ],
  encerradas: [
    { id: 'gestao-de-projetos-2026-2', nome: 'Gestão de Projetos', codigo: '2N56 · 5N56', dias: 'Seg e Qui noite', diaSemana: 'Seg', local: '', periodo: '03/08 – 14/11', cor: '#55655B', encerrada: true,
      notas: { u1: '8,5', u2: '9,0', rec: '', resultado: '8,8', faltas: '4', situacao: 'APROVADO' } },
  ],
  historico: [
    { semestre: '2026.1', disciplinas: [{ codigo: 'RCC1712', nome: 'Administração de Sistemas Operacionais', u1: '9,2', u2: '9,2', rec: '', resultado: '9,2', faltas: '8', situacao: 'APROVADO' }] },
  ],
};

const dias = (...f: [string, number][]) => f.map(([data, faltas]) => ({ data, situacao: faltas ? `${faltas} Falta(s)` : 'Presente', faltas }));
export const mockDetalhes: DetalheTurma[] = [
  { turmaId: 'gestao-de-projetos-2026-2', professores: ['ANA PAULA MARTINS'], andamento: { ministradas: '36', total: '36', pct: '100' }, avaliacoes: { av1: '8,5', av2: '9,0', av3: '', nota: '8,8', reposicao: '' },
    topicos: [{ titulo: 'Encerramento e entrega final', inicio: '14/11', fim: '14/11', itens: [{ titulo: 'Modelo_relatorio_final.pdf', tipo: 'arquivo', arquivo: 'C1B2C3D4E5F60001' }] }],
    frequencia: { presencas: '32', aulasRegistradas: '36', pctRegistradas: '89', aulasCH: '36', pctCH: '89', dias: dias(['04/08', 0], ['22/09', 4]) } },
  { turmaId: 'iot', professores: ['CARLOS ALMEIDA ROCHA'], andamento: { ministradas: '60', total: '72', pct: '83' }, avaliacoes: { av1: '9,5', av2: '', av3: '', nota: '', reposicao: '' },
    frequencia: { presencas: '56', aulasRegistradas: '60', pctRegistradas: '93', aulasCH: '72', pctCH: '78', dias: dias(['03/08', 0], ['10/08', 4]) } },
  { turmaId: 'cab', professores: ['PROFESSOR EXEMPLO DA SILVA'],
    topicos: [
      { titulo: 'Introdução ao Cabeamento Estruturado', inicio: '04/08', fim: '04/08', itens: [{ titulo: 'Aula 1.1 - Introducao_ao_cabeamento.pdf', tipo: 'arquivo', arquivo: 'A1B2C3D4E5F60001' }] },
      { titulo: 'Perturbações e Parâmetros Elétricos em Cabeamento', inicio: '11/08', fim: '11/08', itens: [{ titulo: 'Aula 2 - Perturbacoes_e_parametros_eletricos.pdf', tipo: 'arquivo', arquivo: 'A1B2C3D4E5F60002' }, { titulo: 'Aula 2.1 - lista_02.pdf', tipo: 'arquivo', arquivo: 'A1B2C3D4E5F60003' }] },
      { titulo: 'Cabeamento Metálico e Normas', inicio: '18/08', fim: '18/08', itens: [{ titulo: 'Aula 3 - Cabeamento_metalico_e_normas.pdf', tipo: 'arquivo', arquivo: 'A1B2C3D4E5F60004' }, { titulo: 'Vídeo: Certificação de cabos', tipo: 'video', url: 'https://exemplo.org' }] },
    ],
    novidades: [{ data: '18/11', texto: 'Novo Tópico de Aula: Desenvolvimento do Trabalho Final' }],
    andamento: { ministradas: '64', total: '72', pct: '89' }, avaliacoes: { av1: '9,1', av2: '', av3: '', nota: '', reposicao: '' },
    frequencia: { presencas: '64', aulasRegistradas: '64', pctRegistradas: '100', aulasCH: '72', pctCH: '89', dias: dias(['04/08', 0]) } },
  { turmaId: 'red', professores: ['MARCOS ANTONIO PEREIRA'], novidades: [{ data: '28/10', texto: 'Novo conteúdo adicionado' }, { data: '14/10', texto: 'Novo Tópico de Aula: Viagem Técnica - Aula Extra [Adicional]' }, { data: '19/08', texto: 'Novo Vídeo: Configuração Ambiente de testes' }],
    topicos: [
      { titulo: 'Introdução', inicio: '05/08', fim: '05/08', itens: [{ titulo: 'Aula_01_Introducao.pdf', tipo: 'arquivo', arquivo: 'B1B2C3D4E5F60001' }] },
      { titulo: 'FTP e SSH', inicio: '12/08', fim: '12/08', itens: [{ titulo: 'Aula_2_FTP_SSH_2026.pdf', tipo: 'arquivo', arquivo: 'B1B2C3D4E5F60002' }] },
      { titulo: 'DHCP', inicio: '19/08', fim: '19/08', itens: [{ titulo: 'Aula_3_DHCP_2026.pdf', tipo: 'arquivo', arquivo: 'B1B2C3D4E5F60003' }, { titulo: 'Video de Apoio', tipo: 'video', url: 'https://exemplo.org' }, { titulo: 'Configuração Ambiente de testes', tipo: 'link', url: 'https://exemplo.org' }] },
      { titulo: 'NTP', inicio: '26/08', fim: '26/08', itens: [{ titulo: 'aula4-ntp.pdf', tipo: 'arquivo', arquivo: 'B1B2C3D4E5F60004' }] },
      { titulo: 'Avaliação 03', inicio: '03/12', fim: '03/12', descricao: 'Avaliação teórica e sem consulta.\nConteúdo\n- Todo o conteúdo visto até agora.', itens: [] },
    ],
    andamento: { ministradas: '76', total: '72', pct: '106' }, avaliacoes: { av1: '10,0', av2: '9,0', av3: '', nota: '', reposicao: '' },
    frequencia: { presencas: '72', aulasRegistradas: '76', pctRegistradas: '100', aulasCH: '72', pctCH: '100', dias: dias(['21/10', 0], ['28/10', 4], ['04/11', 0]) } },
  { turmaId: 'scr', professores: ['ANA PAULA FERREIRA'], andamento: { ministradas: '40', total: '48', pct: '83' }, avaliacoes: { av1: '', av2: '', av3: '', nota: '', reposicao: '' },
    frequencia: { presencas: '40', aulasRegistradas: '40', pctRegistradas: '100', aulasCH: '48', pctCH: '83', dias: dias(['06/08', 0]) } },
  { turmaId: 'web', professores: ['RAFAEL COSTA MENDES'], andamento: { ministradas: '60', total: '72', pct: '83' }, avaliacoes: { av1: '', av2: '', av3: '', nota: '', reposicao: '' },
    frequencia: { presencas: '60', aulasRegistradas: '60', pctRegistradas: '100', aulasCH: '72', pctCH: '83', dias: dias(['07/08', 0]) } },
];

export const mockExtras: import('./types').TurmaExtras = {
  plano: {
    metodologia: 'A disciplina será desenvolvida por meio de aulas expositivas, atividades práticas em laboratório e trabalho final.',
    avaliacao: 'Duas provas escritas e um trabalho final com apresentação.',
    atendimento: 'Terças-feiras, das 17h00 às 18h45.',
    cronograma: [
      { inicio: '04/08/2026', fim: '04/08/2026', descricao: 'Introdução ao Cabeamento Estruturado' },
      { inicio: '11/08/2026', fim: '11/08/2026', descricao: 'Perturbações e parâmetros elétricos' },
      { inicio: '18/08/2026', fim: '18/08/2026', descricao: 'Cabeamento metálico e normas' },
    ],
    avaliacoes: [{ data: '29/09/2026', descricao: 'Avaliação 01' }, { data: '03/11/2026', descricao: 'Avaliação 02' }],
    basicas: [{ tipo: 'Livro', descricao: 'AUTOR, A. Redes de computadores e a Internet. São Paulo: Pearson, 2006.' }],
    complementares: [{ tipo: 'Livro', descricao: 'OUTRO, B. Cabling: the complete guide to network wiring. 2010.' }],
  },
  programa: {
    componente: 'ENG1721 - CABEAMENTO ESTRUTURADO', cargaHoraria: '90 horas', unidade: 'CAMPUS SOMBRIO', tipo: 'DISCIPLINA', modalidade: 'Presencial', periodo: '2026.2',
    ementa: 'Conceitos básicos de cabeamento estruturado, normas, meios de transmissão, projeto, certificação e documentação.',
    objetivos: 'Implementar cabeamento estruturado seguindo as normas vigentes e interpretar relatórios de certificação.',
    conteudo: 'UNIDADE 1 - Meios de transmissão\n1.1 Cabos metálicos\n1.2 Fibras ópticas\n\nUNIDADE 2 - Normas e projeto\n2.1 Normas ABNT e TIA/EIA',
  },
};

const nota = (u1: string, u2: string, resultado: string, faltas: string) => ({ u1, u2, rec: '', resultado, faltas, situacao: 'APROVADO' });
export const mockSemestres: import('./types').Semestres = {
  atual: mock.aluno.semestre,
  semestres: [
    { semestre: mock.aluno.semestre, turmas: [...mock.turmas, ...(mock.encerradas ?? [])] },
    { semestre: '2026.1', turmas: [
      { id: 'administracao-de-sistemas-operacionais-2026-1', nome: 'Administração de Sistemas Operacionais', codigo: '5N1234', dias: 'Qui noite', diaSemana: 'Qui', local: '', periodo: '23/02 – 03/07', cor: '#0E7C86', notas: nota('9,2', '9,2', '9,2', '8') },
      { id: 'banco-de-dados-2026-1', nome: 'Banco de Dados', codigo: '4N1234 · 7N4', dias: 'Qua e Sáb noite', diaSemana: 'Qua', local: '', periodo: '19/02 – 29/05', cor: '#17713D', notas: nota('8,0', '9,5', '8,8', '4') },
    ] },
    { semestre: '2025.2', turmas: [
      { id: 'redes-de-computadores-2025-2', nome: 'Redes de Computadores', codigo: '2N1234', dias: 'Seg noite', diaSemana: 'Seg', local: '', periodo: '04/08 – 12/12', cor: '#0E7C86', notas: nota('7,5', '8,0', '7,8', '6') },
    ] },
  ],
};
export const mockDetalhesAnteriores: import('./types').DetalheTurma[] = mockSemestres.semestres.slice(1).flatMap((s) => s.turmas).map((t) => ({
  turmaId: t.id, professores: ['PROFESSOR EXEMPLO'],
  topicos: [{ titulo: 'Apresentação da disciplina', inicio: '19/02', fim: '19/02', itens: [{ titulo: 'plano-de-ensino.pdf', tipo: 'arquivo', arquivo: 'A1B2C3D4E5F60009' }] }],
}));

/** Modo demonstração: SIGAA no ar e sem aviso (troque para ver o mural: sigaa 'fora' e um aviso com bloqueiaLogin). */
export const mockStatus: import('./types').StatusSigaa = { sigaa: 'no-ar', loginBloqueado: false, avisos: [] };
