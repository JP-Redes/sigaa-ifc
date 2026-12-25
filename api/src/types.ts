// Mesmo formato de src/data/types.ts do app.
export type Notas = { u1: string; u2: string; rec: string; resultado: string; faltas: string; situacao: string };
export type Turma = {
  id: string; nome: string; codigo: string; dias: string;
  diaSemana: 'Seg' | 'Ter' | 'Qua' | 'Qui' | 'Sex' | 'Sáb';
  local: string; periodo: string; cor: string;
  aviso?: { data: string; texto: string };
  notas?: Notas;
  /** Turma do semestre atual que já terminou (saiu do portal do SIGAA; só consulta). */
  encerrada?: boolean;
};
export type Tarefa = { id: string; turmaId: string; turma: string; tipo: string; nome: string; prazo: string };
export type Aluno = {
  nome: string; matricula: string; curso: string; campus: string; nivel: string; status: string;
  entrada: string; mc: string; ira: string; semestre: string; foto?: FotoRef;
  integralizado: string; chPendente: string;
};
export type Disciplina = { codigo: string; nome: string } & Notas;
export type Periodo = { semestre: string; disciplinas: Disciplina[] };
/** Aviso do mural (GET /status). `ativo`: já começou; antes disso é um aviso antecipado. */
export type AvisoMural = { titulo: string; texto: string; previsao?: string; inicio?: string; fim?: string; ativo: boolean; bloqueiaLogin: boolean };
/** GET /status: se o SIGAA está no ar (vigiado pela API) e os avisos escritos à mão. */
export type StatusSigaa = { sigaa: 'no-ar' | 'fora' | 'desconhecido'; desde?: string; verificadoEm?: string; loginBloqueado: boolean; avisos: AvisoMural[] };
export type Dados = {
  aluno: Aluno; turmas: Turma[]; tarefas: Tarefa[]; historico: Periodo[];
  /** Turmas do semestre atual que já encerraram (fora de `turmas`, que segue só com as em andamento). */
  encerradas?: Turma[];
};
/** GET /semestres: o semestre atual e as turmas de cada semestre, do mais recente para o mais antigo. */
export type Semestres = { atual: string; semestres: { semestre: string; turmas: Turma[] }[] };

export type DiaFrequencia = { data: string; situacao: string; faltas: number };
export type Frequencia = {
  presencas: string; aulasRegistradas: string; pctRegistradas: string; aulasCH: string; pctCH: string;
  dias: DiaFrequencia[];
};
export type Avaliacoes = { av1: string; av2: string; av3: string; nota: string; reposicao: string };
export type Andamento = { ministradas: string; total: string; pct: string };
/** Dados que só existem dentro da turma virtual (um conjunto de requisições por turma). */
/** `tarefa`: envio de tarefa no SIGAA (não baixa nada); `descricao`: texto do material ou o prazo da tarefa. */
export type ItemTopico = { titulo: string; tipo: 'arquivo' | 'link' | 'video' | 'tarefa' | 'outro'; descricao?: string; url?: string; arquivo?: string };
/** Tópico de aula publicado pelo professor: o texto dele (com quebras de linha) e os materiais dentro. */
export type Topico = { titulo: string; inicio: string; fim: string; descricao?: string; itens: ItemTopico[] };
export type Novidade = { data: string; texto: string };
export type DetalheTurma = {
  turmaId: string; frequencia?: Frequencia; avaliacoes?: Avaliacoes; andamento?: Andamento;
  topicos?: Topico[]; novidades?: Novidade[]; professores?: string[];
};

/** Foto servida pelo SIGAA em /shared/verFoto?idFoto=…&key=…; a API repassa (redimensionada) em GET /foto. */
export type FotoRef = { id: string; key: string };
export type Docente = { nome: string; departamento?: string; formacao?: string; usuario?: string; email?: string; foto?: FotoRef };
export type Discente = { nome: string; curso?: string; matricula?: string; usuario?: string; email?: string; foto?: FotoRef };
export type Participantes = { docentes: Docente[]; discentes: Discente[] };
export type Cronograma = { inicio: string; fim: string; descricao: string };
export type Referencia = { tipo: string; descricao: string };
export type PlanoEnsino = {
  metodologia?: string; avaliacao?: string; atendimento?: string;
  cronograma: Cronograma[]; avaliacoes: { data: string; descricao: string }[];
  basicas: Referencia[]; complementares: Referencia[];
};
export type DataAvaliacao = { data: string; hora: string; descricao: string };
export type Noticia = { titulo: string; data: string };
export type TarefaTurma = { titulo: string; periodo: string; nota: boolean; envios: number };
export type SecaoTurma = 'participantes' | 'plano' | 'avaliacoes' | 'noticias' | 'tarefas' | 'programa';
export type TurmaExtras = {
  participantes?: Participantes; plano?: PlanoEnsino; avaliacoes?: DataAvaliacao[]; noticias?: Noticia[]; tarefas?: TarefaTurma[]; programa?: Programa;
};

export type CampoPerfil = { rotulo: string; valor: string };
export type SecaoPerfil = { titulo: string; campos: CampoPerfil[] };
/** "Meus Dados Pessoais". Documentos (CPF, RG…) saem mascarados: só os 2 últimos dígitos. */
export type DadosPessoais = { secoes: SecaoPerfil[] };
export type Programa = {
  componente?: string; cargaHoraria?: string; unidade?: string; tipo?: string; modalidade?: string; periodo?: string;
  ementa?: string; objetivos?: string; conteudo?: string;
};
