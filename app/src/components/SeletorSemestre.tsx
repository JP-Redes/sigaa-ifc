import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Semestres } from '../data/types';
import { colors, fonts, themed } from '../theme';

type Props = {
  visivel: boolean;
  semestres: Semestres | null;
  /** Semestre mostrado agora na aba Turmas. */
  selecionado: string;
  carregando: boolean;
  erro: string | null;
  onEscolher: (semestre: string) => void;
  onFechar: () => void;
  onTentar: () => void;
};

/** Caixa de seleção de semestre (como "Ver turmas anteriores" do SIGAA), aberta de baixo para cima. */
export function SeletorSemestre({ visivel, semestres, selecionado, carregando, erro, onEscolher, onFechar, onTentar }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visivel} transparent animationType="slide" onRequestClose={onFechar} statusBarTranslucent>
      <Pressable style={s.fundo} onPress={onFechar} accessibilityRole="button" accessibilityLabel="Fechar seleção de semestre" />
      <View style={[s.folha, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={s.alca} />
        <Text style={s.titulo}>Semestre</Text>
        <Text style={s.sub}>As turmas do semestre escolhido aparecem na aba Turmas.</Text>
        {carregando && (
          <View style={s.estado}><ActivityIndicator color={colors.accent} /><Text style={s.sub}>Buscando seus semestres no SIGAA…</Text></View>
        )}
        {!carregando && erro && (
          <View style={s.estado}>
            <Text style={s.erro}>{erro}</Text>
            <Pressable onPress={onTentar} accessibilityRole="button" style={s.tentar}><Text style={s.tentarT}>Tentar de novo</Text></Pressable>
          </View>
        )}
        {!carregando && !erro && semestres && (
          <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 8 }}>
            {semestres.semestres.map(({ semestre, turmas }) => {
              const sel = semestre === selecionado;
              const atual = semestre === semestres.atual;
              return (
                <Pressable key={semestre} onPress={() => onEscolher(semestre)} accessibilityRole="radio" accessibilityState={{ checked: sel }}
                  accessibilityLabel={`${semestre}${atual ? ', semestre atual' : ''}, ${turmas.length} turmas`} style={[s.item, sel && s.itemSel]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[s.sem, sel && s.selT]}>{semestre}{atual ? '  ·  atual' : ''}</Text>
                    <Text style={[s.qtd, sel && s.selT]}>{turmas.length} {turmas.length === 1 ? 'turma' : 'turmas'}</Text>
                  </View>
                  {sel && <Text style={[s.check, s.selT]}>✓</Text>}
                </Pressable>
              );
            })}
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}

const s = themed(() => ({
  fundo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  folha: { backgroundColor: colors.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 10, gap: 10 },
  alca: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.line, marginBottom: 6 },
  titulo: { fontFamily: fonts.display, fontSize: 22, color: colors.ink },
  sub: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  estado: { alignItems: 'center', gap: 12, paddingVertical: 24 },
  erro: { fontFamily: fonts.semi, fontSize: 14, color: colors.dangerInk, textAlign: 'center' },
  tentar: { minHeight: 44, paddingHorizontal: 18, borderRadius: 22, backgroundColor: colors.accent, justifyContent: 'center' },
  tentarT: { fontFamily: fonts.bold, color: '#fff' },
  item: { flexDirection: 'row', alignItems: 'center', minHeight: 60, paddingHorizontal: 16, borderRadius: 18, backgroundColor: colors.card },
  itemSel: { backgroundColor: colors.accent },
  sem: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink },
  qtd: { fontFamily: fonts.body, fontSize: 13, color: colors.muted, marginTop: 2 },
  selT: { color: '#fff' },
  check: { fontFamily: fonts.bold, fontSize: 18 },
}));
