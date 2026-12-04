import { Pressable, Text, View } from 'react-native';
import { Card, Stat } from '../components/ui';
import { cascata, Entrada, Toque } from '../components/anim';
import { DIAS_SEMANA, diasDaTurma, temAulaNoDia, turnoNoDia } from '../data/agendaLogica';
import { Dados } from '../data/types';
import { colors, fonts, themed } from '../theme';

const QUANDO: Record<string, string> = { 'manhã': 'HOJE DE MANHÃ', tarde: 'HOJE À TARDE', noite: 'HOJE À NOITE' };
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const NOMES = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

type Props = { dados: Dados; abrirTurma: (id: string) => void; verTarefas: () => void; semestre: string; trocarSemestre: () => void };

export default function Home({ dados, abrirTurma, verTarefas, semestre, trocarSemestre }: Props) {
  const hoje = new Date();
  const dia = hoje.getDay();
  // uma turma pode ter aula em mais de um dia ("Ter e Sáb noite"): vale qualquer um deles, dentro do período da turma
  const turmaHoje = dados.turmas.find((t) => temAulaNoDia(t, hoje));
  const aviso = dados.turmas.find((t) => t.aviso);
  const primeiro = dados.aluno.nome.split(' ').slice(0, 2).join(' ');

  return (
    <View style={{ gap: 20 }}>
      <View style={s.head}>
        <View style={{ flex: 1 }}>
          <Text style={s.date}>{NOMES[hoje.getDay()]}, {hoje.getDate()} de {MESES[hoje.getMonth()]}</Text>
          <Text style={s.hello}>Olá, {primeiro}</Text>
        </View>
        <View style={s.avatar}><Text style={s.avatarText}>{primeiro.split(' ').map((p) => p[0]).join('')}</Text></View>
      </View>

      {turmaHoje ? (
        <Entrada atraso={60}>
          <Toque onPress={() => abrirTurma(turmaHoje.id)} accessibilityRole="button" style={s.hero}>
            <View style={s.heroTop}>
              <Text style={s.heroKicker}>{QUANDO[turnoNoDia(turmaHoje.dias, dia)] ?? 'HOJE'}</Text>
              <Text style={s.heroChip}>{turmaHoje.local}</Text>
            </View>
            <Text style={s.heroTitle}>{turmaHoje.nome}</Text>
            <Text style={s.heroSub}>Código {turmaHoje.codigo}</Text>
          </Toque>
        </Entrada>
      ) : (
        <Card><Text style={s.none}>Sem aula hoje.</Text></Card>
      )}

      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Stat label="Média de conclusão" value={dados.aluno.mc.slice(0, 4)} />
        <Toque onPress={trocarSemestre} accessibilityRole="button" accessibilityLabel={`Semestre ${semestre}. Toque para escolher outro semestre`} style={s.semestre}>
          <Text style={s.semLabel}>Semestre</Text>
          <View style={s.semLinha}>
            <Text style={s.semValor}>{semestre}</Text>
            <Text style={s.semSeta}>▾</Text>
          </View>
          <Text style={s.semDica}>{semestre === dados.aluno.semestre ? 'Ver anteriores' : 'Anterior · trocar'}</Text>
        </Toque>
      </View>

      <View style={{ gap: 10 }}>
        <Text style={s.section}>Sua semana</Text>
        {dados.turmas.map((t, i) => {
          const hojeAtiva = temAulaNoDia(t, hoje);
          const dias = diasDaTurma(t.dias).map((d) => DIAS_SEMANA[d]).join('/') || t.diaSemana;
          return (
            <Entrada key={t.id} atraso={120 + cascata(i)}>
              <Toque onPress={() => abrirTurma(t.id)} accessibilityRole="button"
                style={[s.week, hojeAtiva && { backgroundColor: colors.accent }]}>
                <Text style={[s.weekDay, hojeAtiva && { color: '#D5F0DE' }]}>{dias}</Text>
                <Text style={[s.weekName, hojeAtiva && { color: '#fff' }]}>{t.nome}</Text>
              </Toque>
            </Entrada>
          );
        })}
      </View>

      {dados.tarefas.length > 0 && (
        <View style={{ gap: 10 }}>
          <View style={s.rowHead}>
            <Text style={s.section}>Próximas atividades</Text>
            <Pressable onPress={verTarefas} accessibilityRole="button" style={s.ver}><Text style={s.verText}>Ver todas</Text></Pressable>
          </View>
          {dados.tarefas.slice(0, 3).map((t, i) => (
            <Entrada key={t.id} atraso={200 + cascata(i)}>
              <Card>
                <Text style={s.avisoMeta}>{t.tipo} · {t.prazo} · {t.turma}</Text>
                <Text style={s.avisoText}>{t.nome}</Text>
              </Card>
            </Entrada>
          ))}
        </View>
      )}

      {aviso?.aviso && (
        <Card>
          <Text style={s.avisoMeta}>Último aviso · {aviso.nome} · {aviso.aviso.data}</Text>
          <Text style={s.avisoText}>{aviso.aviso.texto}</Text>
        </Card>
      )}
    </View>
  );
}

const s = themed(() => ({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  semestre: { flex: 1, backgroundColor: colors.card, borderRadius: 20, padding: 16, gap: 2, borderWidth: 1, borderColor: colors.line },
  semLabel: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  semLinha: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  semValor: { fontFamily: fonts.display, fontSize: 26, color: colors.ink },
  semSeta: { fontFamily: fonts.bold, fontSize: 18, color: colors.accent },
  semDica: { fontFamily: fonts.semi, fontSize: 12, color: colors.accent },
  date: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  hello: { fontFamily: fonts.display, fontSize: 26, color: colors.ink, marginTop: 2 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: fonts.bold, color: '#fff' },
  hero: { backgroundColor: colors.deep, borderRadius: 24, padding: 20, gap: 12 },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroKicker: { fontFamily: fonts.semi, fontSize: 12, letterSpacing: 1, color: colors.onDeepMuted },
  heroChip: { fontFamily: fonts.body, fontSize: 12, color: '#fff', backgroundColor: '#1F4D32', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, overflow: 'hidden' },
  heroTitle: { fontFamily: fonts.display, fontSize: 24, color: '#fff', lineHeight: 28 },
  heroSub: { fontFamily: fonts.body, fontSize: 13, color: colors.onDeepMuted },
  none: { fontFamily: fonts.semi, fontSize: 15, color: colors.ink },
  section: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink },
  week: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.card, borderRadius: 18, paddingHorizontal: 14, minHeight: 56 },
  weekDay: { minWidth: 44, fontFamily: fonts.bold, fontSize: 13, color: colors.accent },
  weekName: { flex: 1, fontFamily: fonts.semi, fontSize: 14, color: colors.ink, paddingVertical: 12 },
  rowHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  ver: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  verText: { fontFamily: fonts.semi, fontSize: 14, color: colors.accent },
  avisoMeta: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  avisoText: { fontFamily: fonts.semi, fontSize: 15, color: colors.ink },
}));
