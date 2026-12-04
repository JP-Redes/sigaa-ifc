import { Text, View } from 'react-native';
import { Card, Title } from '../components/ui';
import { cascata, Entrada } from '../components/anim';
import { Dados } from '../data/types';
import { colors, fonts, themed } from '../theme';

export default function Tarefas({ dados }: { dados: Dados }) {
  return (
    <View style={{ gap: 16 }}>
      <Title>Tarefas e avaliações</Title>
      {dados.tarefas.map((t, i) => (
        <Entrada key={t.id} atraso={cascata(i)}>
          <Card>
            <View style={s.top}>
              <Text style={s.meta}>{t.turma}</Text>
              <Text style={s.badge}>{t.tipo} · {t.prazo}</Text>
            </View>
            <Text style={s.name}>{t.nome}</Text>
          </Card>
        </Entrada>
      ))}
    </View>
  );
}

const s = themed(() => ({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  meta: { flex: 1, fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  badge: { fontFamily: fonts.semi, fontSize: 12, color: colors.dangerInk, backgroundColor: colors.dangerBg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, overflow: 'hidden' },
  name: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink },
}));
