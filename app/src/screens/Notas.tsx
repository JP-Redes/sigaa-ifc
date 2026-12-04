import { Text, View } from 'react-native';
import { Card, Stat, Title } from '../components/ui';
import { cascata, Entrada } from '../components/anim';
import { Dados, DetalheTurma } from '../data/types';
import { colors, fonts, themed } from '../theme';

const v = (s?: string) => (s && s.length ? s : '—');

export default function Notas({ dados, detalhes }: { dados: Dados; detalhes: DetalheTurma[] | null }) {
  const anteriores = dados.historico.slice(1);
  return (
    <View style={{ gap: 16 }}>
      <Title>Notas</Title>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Stat label="MC" value={dados.aluno.mc} />
        <Stat label="IRA" value={dados.aluno.ira} />
      </View>

      <Text style={s.section}>Semestre {dados.aluno.semestre}</Text>
      {dados.turmas.map((t, i) => {
        const a = detalhes?.find((d) => d.turmaId === t.id)?.avaliacoes;
        return (
          <Entrada key={t.id} atraso={cascata(i)}>
          <Card>
            <Text style={s.name}>{t.nome}</Text>
            <View style={s.grid}>
              <Cel l="AV1" v={v(a?.av1)} /><Cel l="AV2" v={v(a?.av2)} /><Cel l="AV3" v={v(a?.av3)} />
              <Cel l="Unid. 1" v={v(t.notas?.u1)} /><Cel l="Unid. 2" v={v(t.notas?.u2)} /><Cel l="Faltas" v={v(t.notas?.faltas)} />
            </View>
            {!detalhes && <Text style={s.meta}>AV1–AV3 carregando…</Text>}
          </Card>
          </Entrada>
        );
      })}

      {anteriores.map((p) => (
        <View key={p.semestre} style={{ gap: 12 }}>
          <Text style={s.section}>{p.semestre}</Text>
          {p.disciplinas.map((d) => (
            <Card key={d.codigo}>
              <Text style={s.name}>{d.nome}</Text>
              <View style={s.grid}>
                <Cel l="Unid. 1" v={v(d.u1)} /><Cel l="Unid. 2" v={v(d.u2)} /><Cel l="Resultado" v={v(d.resultado)} /><Cel l="Faltas" v={v(d.faltas)} />
              </View>
              <Text style={[s.sit, d.situacao.startsWith('APROVADO') ? { color: colors.accent } : { color: colors.dangerInk }]}>{d.situacao || '—'}</Text>
            </Card>
          ))}
        </View>
      ))}
    </View>
  );
}

const Cel = ({ l, v: val }: { l: string; v: string }) => (
  <View style={s.cel}><Text style={s.celL}>{l}</Text><Text style={s.celV}>{val}</Text></View>
);

const s = themed(() => ({
  section: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink, marginTop: 4 },
  name: { fontFamily: fonts.bold, fontSize: 15, color: colors.ink },
  meta: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 6 },
  cel: { minWidth: 72, gap: 2 },
  celL: { fontFamily: fonts.body, fontSize: 11, color: colors.muted },
  celV: { fontFamily: fonts.display, fontSize: 18, color: colors.ink },
  sit: { fontFamily: fonts.bold, fontSize: 12, marginTop: 4 },
}));
