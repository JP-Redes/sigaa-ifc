import { Switch, Text, View } from 'react-native';
import { Card, Stat, Title } from '../components/ui';
import { BarraAnimada, Toque } from '../components/anim';
import { Documentos } from '../components/PerfilExtras';
import { Dados } from '../data/types';
import { colors, fonts, themed, useTema } from '../theme';

export default function Perfil({ dados, aoSair }: { dados: Dados; aoSair: () => void }) {
  const a = dados.aluno;
  const { escuro, alternar } = useTema();
  return (
    <View style={{ gap: 16 }}>
      <Title>Perfil</Title>
      <Card style={{ padding: 20, gap: 12, alignItems: 'flex-start' }}>
        <View style={s.avatar}><Text style={s.avatarText}>{a.nome.split(' ').slice(0, 2).map((p) => p[0]).join('')}</Text></View>
        <Text style={s.name}>{a.nome}</Text>
        <Text style={s.meta}>{a.curso} · {a.campus}{'\n'}{a.nivel} · {a.status} · Entrada {a.entrada}</Text>
      </Card>
      <Card>
        <Text style={s.meta}>Curso integralizado</Text>
        <Text style={s.big}>{a.integralizado}%</Text>
        <View style={s.track}><BarraAnimada pct={Number(a.integralizado) || 0} cor={colors.accent} style={s.fill} /></View>
        <Text style={s.meta}>{a.chPendente} h pendentes</Text>
      </Card>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Stat label="MC" value={a.mc} />
        <Stat label="IRA" value={a.ira} />
      </View>
      <Documentos />
      <Card style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 56 }}>
        <Text style={s.name}>Tema escuro</Text>
        <Switch value={escuro} onValueChange={alternar} accessibilityLabel="Tema escuro" trackColor={{ true: colors.accent, false: colors.muted }} thumbColor="#fff" ios_backgroundColor={colors.muted} />
      </Card>
      <Toque onPress={aoSair} accessibilityRole="button" style={s.sair}><Text style={s.sairText}>Sair</Text></Toque>
    </View>
  );
}

const s = themed(() => ({
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: fonts.bold, fontSize: 22, color: '#fff' },
  sair: { minHeight: 52, borderRadius: 16, backgroundColor: colors.dangerBg, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  sairText: { fontFamily: fonts.bold, fontSize: 15, color: colors.dangerInk },
  big: { fontFamily: fonts.display, fontSize: 28, color: colors.ink },
  track: { height: 10, borderRadius: 5, backgroundColor: colors.chip, overflow: 'hidden', marginVertical: 6 },
  fill: { height: 10 },
  name: { fontFamily: fonts.bold, fontSize: 18, color: colors.ink },
  meta: { fontFamily: fonts.body, fontSize: 14, color: colors.muted, lineHeight: 20 },
}));
