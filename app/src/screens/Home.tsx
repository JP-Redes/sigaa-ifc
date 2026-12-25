import { Pressable, Text, View } from 'react-native';
import { Chip, Grupo, Iniciais, Linha, Numero, PontoPrazo, Prazo, Rotulo, Secao } from '../components/ui';
import { cascata, Entrada } from '../components/anim';
import { temAulaNoDia, turnoNoDia } from '../data/agendaLogica';
import { Dados, DetalheTurma, StatusSigaa, Turma } from '../data/types';
import { Mural } from '../components/Mural';
import { colors, fonts, RAIO, tabular, themed } from '../theme';

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const NOMES = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const TURNOS = ['manhã', 'tarde', 'noite'] as const;
const NOME_TURNO: Record<string, string> = { 'manhã': 'Manhã', tarde: 'Tarde', noite: 'Noite' };
/** Turno pela hora do aparelho: até 12h manhã, até 18h tarde, depois noite. */
const turnoAgora = (d: Date) => (d.getHours() < 12 ? 0 : d.getHours() < 18 ? 1 : 2);
/** "8,3912" -> "8,39" */
export const media = (v: string) => { const n = Number(v.replace(',', '.')); return Number.isFinite(n) && v ? n.toFixed(2).replace('.', ',') : '—'; };

type Props = {
  dados: Dados; detalhes: DetalheTurma[] | null; abrirTurma: (id: string) => void; verTarefas: () => void; verBoletim: () => void;
  semestre: string; trocarSemestre: () => void; status?: StatusSigaa | null;
};

export default function Home({ dados, detalhes, abrirTurma, verTarefas, verBoletim, semestre, trocarSemestre, status = null }: Props) {
  const hoje = new Date();
  const primeiro = dados.aluno.nome.split(' ').slice(0, 2).map((p) => p[0] + p.slice(1).toLowerCase()).join(' ');
  const aviso = dados.turmas.find((t) => t.aviso);

  // aulas de hoje em ordem de turno; a do turno atual (ou a próxima) fica em destaque
  const aulas = dados.turmas
    .filter((t) => temAulaNoDia(t, hoje))
    .map((t) => ({ t, turno: turnoNoDia(t.dias, hoje.getDay()) }))
    .sort((a, b) => TURNOS.indexOf(a.turno as never) - TURNOS.indexOf(b.turno as never));
  const agora = turnoAgora(hoje);
  const destaque = aulas.findIndex((a) => TURNOS.indexOf(a.turno as never) >= agora || !a.turno);
  /** A aula em destaque é do turno de agora (está acontecendo) ou de um turno mais tarde (é a próxima). */
  const jaComecou = destaque >= 0 && TURNOS.indexOf(aulas[destaque].turno as never) === agora;
  // todas as matérias do semestre já terminaram: no lugar da agenda do dia, o resumo do semestre
  const fimDeSemestre = !dados.turmas.length && !!dados.encerradas?.length;

  return (
    <View style={{ gap: 32 }}>
      <View>
        <Rotulo>{NOMES[hoje.getDay()]}, {hoje.getDate()} de {MESES[hoje.getMonth()]}</Rotulo>
        <View style={s.cab}>
          <Text style={s.ola} numberOfLines={2}>Olá, {primeiro}</Text>
          <Iniciais nome={dados.aluno.nome} />
        </View>
      </View>

      <Mural status={status} logado />

      <View style={s.mediaLinha}>
        <Numero rotulo="Média de conclusão" valor={media(dados.aluno.mc)} />
        <Chip label={semestre} seta onPress={trocarSemestre} rotuloA11y={`Semestre ${semestre}. Toque para escolher outro semestre`} />
      </View>

      {fimDeSemestre && <FimDeSemestre dados={dados} detalhes={detalhes} abrirTurma={abrirTurma} verBoletim={verBoletim} />}

      {!fimDeSemestre && <Secao titulo="Hoje" direita={aulas.length ? `${aulas.length} ${aulas.length === 1 ? 'aula' : 'aulas'}` : undefined}>
        <View style={s.linhaTempo}>
          <View style={s.trilho} />
          {aulas.map(({ t, turno }, i) => (
            <Entrada key={t.id} atraso={60 + cascata(i)}>
              <ItemHoje turma={t} turno={turno} agora={i === destaque} jaComecou={jaComecou} passou={destaque >= 0 ? i < destaque : true} onPress={() => abrirTurma(t.id)} />
            </Entrada>
          ))}
          <View style={s.item}>
            <View style={s.ponto} />
            <Rotulo>{aulas.length ? (destaque < 0 ? 'Aulas de hoje encerradas.' : 'Sem mais aulas hoje.') : 'Sem aula hoje.'}</Rotulo>
          </View>
        </View>
      </Secao>}

      {dados.tarefas.length > 0 && (
        <Secao titulo="Próximas atividades" direita="Ver todas" onDireita={verTarefas}>
          <Grupo>
            {dados.tarefas.slice(0, 3).map((t) => (
              <Linha key={t.id} onPress={() => abrirTurma(t.turmaId)} rotuloA11y={`${t.nome}, ${t.turma}, prazo ${t.prazo}`}>
                <PontoPrazo />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={s.nome} numberOfLines={2}>{t.nome}</Text>
                  <Rotulo numberOfLines={1}>{t.turma}</Rotulo>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 3 }}>
                  <Prazo>{t.prazo}</Prazo>
                  <Rotulo>{t.tipo}</Rotulo>
                </View>
              </Linha>
            ))}
          </Grupo>
        </Secao>
      )}

      {aviso?.aviso && (
        <Secao titulo="Último aviso">
          <Pressable onPress={() => abrirTurma(aviso.id)} accessibilityRole="button" style={({ pressed }) => [s.aviso, pressed && { backgroundColor: colors.surfaceStrong }]}>
            <View style={s.avisoCab}>
              <Iniciais nome={aviso.nome} tamanho={36} />
              <View style={{ flex: 1 }}>
                <Text style={s.nome} numberOfLines={1}>{aviso.nome}</Text>
                <Rotulo>{aviso.aviso.data}</Rotulo>
              </View>
            </View>
            <Text style={s.avisoT}>{aviso.aviso.texto}</Text>
          </Pressable>
        </Secao>
      )}
    </View>
  );
}

const num = (v?: string) => { const n = Number((v ?? '').replace(',', '.')); return v && Number.isFinite(n) ? n : null; };
const virgula = (n: number, casas = 1) => n.toFixed(casas).replace('.', ',');

/** Resumo de quando todas as matérias do semestre encerraram: média, aprovações, presença e cada matéria. */
function FimDeSemestre({ dados, detalhes, abrirTurma, verBoletim }: { dados: Dados; detalhes: DetalheTurma[] | null; abrirTurma: (id: string) => void; verBoletim: () => void }) {
  const turmas = dados.encerradas ?? [];
  const det = (id: string) => detalhes?.find((d) => d.turmaId === id);
  const notas = turmas.map((t) => num(t.notas?.resultado)).filter((n): n is number => n !== null);
  const mediaSem = notas.length ? virgula(notas.reduce((a, n) => a + n, 0) / notas.length) : '—';
  const comSituacao = turmas.filter((t) => t.notas?.situacao);
  const aprovadas = comSituacao.filter((t) => /APROV/i.test(t.notas!.situacao) && !/REPROV/i.test(t.notas!.situacao)).length;
  const pcts = turmas.map((t) => num(det(t.id)?.frequencia?.pctCH)).filter((n): n is number => n !== null);
  const presenca = pcts.length ? `${Math.round(pcts.reduce((a, n) => a + n, 0) / pcts.length)}%` : '—';
  const faltas = turmas.reduce((a, t) => a + (det(t.id)?.frequencia?.dias.reduce((x, d) => x + d.faltas, 0) ?? num(t.notas?.faltas) ?? 0), 0);
  const tudoAprovado = comSituacao.length === turmas.length && aprovadas === turmas.length;

  return (
    <View style={{ gap: 32 }}>
      <Entrada>
        <View style={s.fim}>
          <Text style={s.fimT} accessibilityRole="header">O semestre {dados.aluno.semestre} terminou</Text>
          <Text style={s.fimD}>
            {tudoAprovado ? 'Todas as matérias encerraram, com aprovação em todas. ' : 'Todas as matérias já encerraram no SIGAA. '}Boas férias! Este é o resumo do seu semestre.
          </Text>
        </View>
      </Entrada>

      <View style={s.resumo}>
        <Numero rotulo="Média" valor={mediaSem} tamanho={32} />
        <Numero rotulo="Aprovações" valor={comSituacao.length ? `${aprovadas}/${turmas.length}` : '—'} tamanho={32} />
        <Numero rotulo="Presença" valor={presenca} tamanho={32} />
      </View>

      <Secao titulo="Matérias" direita="Ver boletim" onDireita={verBoletim}>
        <Grupo>
          {turmas.map((t, i) => {
            const sit = t.notas?.situacao ?? '';
            const reprov = /REPROV/i.test(sit);
            const f = det(t.id)?.frequencia?.dias.reduce((x, d) => x + d.faltas, 0) ?? num(t.notas?.faltas);
            return (
              <Entrada key={t.id} atraso={cascata(i)}>
                <Linha onPress={() => abrirTurma(t.id)} rotuloA11y={`${t.nome}${sit ? `, ${sit.toLowerCase()}` : ''}${t.notas?.resultado ? `, nota ${t.notas.resultado}` : ''}`}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.nome}>{t.nome}</Text>
                    <Rotulo>{[sit && sit.charAt(0) + sit.slice(1).toLowerCase(), f !== null && `${f} ${f === 1 ? 'falta' : 'faltas'}`].filter(Boolean).join(' · ')}</Rotulo>
                  </View>
                  <Text style={[s.nota, reprov && { color: colors.danger }]}>{t.notas?.resultado || '—'}</Text>
                </Linha>
              </Entrada>
            );
          })}
        </Grupo>
      </Secao>

      <Rotulo style={{ paddingHorizontal: 4 }}>
        {faltas} {faltas === 1 ? 'falta' : 'faltas'} no semestre. As turmas do próximo semestre aparecem aqui quando forem abertas no SIGAA.
      </Rotulo>
    </View>
  );
}

function ItemHoje({ turma, turno, agora, jaComecou, passou, onPress }: { turma: Turma; turno: string; agora: boolean; jaComecou: boolean; passou: boolean; onPress: () => void }) {
  const meta = [turma.local, !NOME_TURNO[turno] && turma.dias].filter(Boolean).join(' · ');
  return (
    <View style={s.item}>
      <View style={[s.ponto, agora && s.pontoAgora]} />
      <Text style={[s.turno, agora && { color: colors.primaryInk }]}>{NOME_TURNO[turno] ?? 'Hoje'}</Text>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${turma.nome}${agora ? ', a próxima aula' : ''}`}
        style={({ pressed }) => [agora ? s.cartaoAgora : s.cartao, pressed && { backgroundColor: colors.surfaceStrong }]}>
        <Text style={[s.nome, agora && { color: colors.primaryInk }, passou && !agora && { color: colors.muted }]}>{turma.nome}</Text>
        {!!meta && <Rotulo>{meta}</Rotulo>}
        {agora && <Text style={s.agoraT}>{jaComecou ? 'Agora' : 'A seguir'}</Text>}
      </Pressable>
    </View>
  );
}

const s = themed(() => ({
  cab: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 4 },
  ola: { flex: 1, fontFamily: fonts.bold, fontSize: 28, letterSpacing: -0.3, color: colors.ink },
  mediaLinha: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  linhaTempo: { paddingLeft: 24, gap: 18 },
  trilho: { position: 'absolute', left: 5, top: 8, bottom: 8, width: 1, backgroundColor: colors.line },
  item: { gap: 4 },
  ponto: { position: 'absolute', left: -24, top: 4, width: 11, height: 11, borderRadius: 6, borderWidth: 1, borderColor: colors.muted, backgroundColor: colors.bg },
  pontoAgora: { backgroundColor: colors.primary, borderColor: colors.primary },
  turno: { fontFamily: fonts.medium, fontSize: 13, color: colors.muted },
  cartao: { gap: 2, paddingVertical: 2, borderRadius: RAIO },
  cartaoAgora: { gap: 2, backgroundColor: colors.surface, borderRadius: RAIO, paddingHorizontal: 16, paddingVertical: 12, marginTop: 2 },
  agoraT: { fontFamily: fonts.medium, fontSize: 13, color: colors.primaryInk, marginTop: 6 },
  nome: { fontFamily: fonts.semi, fontSize: 15, color: colors.ink },
  fim: { backgroundColor: colors.surface, borderRadius: RAIO, padding: 20, gap: 8 },
  fimT: { fontFamily: fonts.bold, fontSize: 20, letterSpacing: -0.2, color: colors.ink },
  fimD: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 22, color: colors.muted },
  resumo: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  nota: { fontFamily: fonts.display, fontSize: 19, color: colors.ink, ...tabular },
  aviso: { backgroundColor: colors.surface, borderRadius: RAIO, padding: 16, gap: 12 },
  avisoCab: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avisoT: { fontFamily: fonts.body, fontSize: 15, lineHeight: 23, color: colors.ink },
}));
