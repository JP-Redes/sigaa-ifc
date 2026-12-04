import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Card, Chip, Row, Title } from '../components/ui';
import { BarraAnimada, cascata, Entrada, Toque } from '../components/anim';
import { Dados, DetalheTurma } from '../data/types';
import { colors, fonts, themed } from '../theme';

const num = (s?: string) => Number((s ?? '').replace(',', '.')) || 0;
export const totalFaltas = (d?: DetalheTurma) => (d?.frequencia?.dias ?? []).reduce((a, x) => a + x.faltas, 0);
/** Regra exibida pelo SIGAA: mínimo de 75% da carga horária. */
const limiteFaltas = (d?: DetalheTurma) => Math.floor(num(d?.frequencia?.aulasCH) * 0.25);

export default function Frequencia({ dados, detalhes, erro }: { dados: Dados; detalhes: DetalheTurma[] | null; erro: string | null }) {
  const [id, setId] = useState<string | null>(null);
  if (erro) return <Card><Text style={s.err}>{erro}</Text></Card>;
  if (!detalhes) return <View style={s.load}><ActivityIndicator color={colors.accent} /><Text style={s.meta}>Lendo as turmas no SIGAA…</Text></View>;

  const turma = dados.turmas.find((t) => t.id === id);
  const det = detalhes.find((d) => d.turmaId === id);
  if (turma && det) {
    const f = det.frequencia;
    const faltas = totalFaltas(det), lim = limiteFaltas(det);
    return (
      <View style={{ gap: 16 }}>
        <Chip label="← Frequência" onPress={() => setId(null)} />
        <Title>{turma.nome}</Title>
        <Card>
          <Row label="Frequência (carga horária)" value={f ? `${f.pctCH}%` : '—'} />
          <Row label="Frequência (aulas registradas)" value={f ? `${f.pctRegistradas}%` : '—'} />
          <Row label="Presenças registradas" value={f?.presencas ?? '—'} />
          <Row label="Aulas ministradas / total" value={det.andamento ? `${det.andamento.ministradas} / ${det.andamento.total}` : '—'} />
          <Row label="Faltas" value={f ? `${faltas}${lim ? ` de ${lim} permitidas` : ''}` : '—'} />
        </Card>
        <Text style={s.nota}>O limite vem da regra de 75% de presença sobre a carga horária (estimativa).</Text>
        <Text style={s.section}>Dias com falta</Text>
        {(f?.dias ?? []).filter((x) => x.faltas > 0).map((x, i) => (
          <Entrada key={x.data} atraso={cascata(i)}>
            <Card><View style={s.dia}><Text style={s.diaData}>{x.data}</Text><Text style={s.diaFalta}>{x.faltas} falta(s)</Text></View></Card>
          </Entrada>
        ))}
        {!(f?.dias ?? []).some((x) => x.faltas > 0) && <Card><Text style={s.meta}>Nenhuma falta registrada.</Text></Card>}
      </View>
    );
  }

  return (
    <View style={{ gap: 14 }}>
      <Title>Frequência</Title>
      {dados.turmas.map((t, i) => {
        const d = detalhes.find((x) => x.turmaId === t.id);
        const pct = num(d?.frequencia?.pctCH);
        const baixo = pct > 0 && pct < 75;
        return (
          <Entrada key={t.id} atraso={cascata(i)}>
            <Toque onPress={() => setId(t.id)} accessibilityRole="button" style={s.card}>
              <View style={s.top}>
                <Text style={s.name}>{t.nome}</Text>
                <Text style={[s.pct, baixo && { color: colors.dangerInk }]}>{d?.frequencia ? `${d.frequencia.pctCH}%` : '—'}</Text>
              </View>
              <View style={s.track}><BarraAnimada pct={pct} cor={baixo ? colors.dangerInk : colors.accent} style={s.fill} /><View style={s.marca} /></View>
              <Text style={s.meta}>{totalFaltas(d)} falta(s){limiteFaltas(d) ? ` · limite ${limiteFaltas(d)}` : ''}</Text>
            </Toque>
          </Entrada>
        );
      })}
    </View>
  );
}

const s = themed(() => ({
  load: { alignItems: 'center', gap: 12, paddingTop: 80 },
  err: { fontFamily: fonts.semi, color: colors.dangerInk },
  card: { backgroundColor: colors.card, borderRadius: 20, padding: 16, gap: 10 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  name: { flex: 1, fontFamily: fonts.bold, fontSize: 15, color: colors.ink },
  pct: { fontFamily: fonts.display, fontSize: 22, color: colors.ink },
  track: { height: 10, borderRadius: 5, backgroundColor: colors.chip, overflow: 'hidden' },
  fill: { height: 10 },
  marca: { position: 'absolute', left: '75%', top: 0, bottom: 0, width: 2, backgroundColor: colors.ink, opacity: 0.35 },
  meta: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  nota: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  section: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink },
  dia: { flexDirection: 'row', justifyContent: 'space-between' },
  diaData: { fontFamily: fonts.bold, fontSize: 15, color: colors.ink },
  diaFalta: { fontFamily: fonts.semi, fontSize: 14, color: colors.dangerInk },
}));
