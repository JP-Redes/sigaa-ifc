import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Semestres } from '../data/types';
import { colors, fonts, RAIO, tabular, themed } from '../theme';
import { IconeCheck } from './Icons';
import { Botao, Rotulo } from './ui';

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
      <View style={[s.folha, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <View style={s.alca} />
        <View style={{ gap: 4 }}>
          <Text style={s.titulo}>Semestre</Text>
          <Rotulo>As turmas do semestre escolhido aparecem na aba Turmas.</Rotulo>
        </View>
        {carregando && (
          <View style={s.estado}><ActivityIndicator color={colors.primaryInk} /><Rotulo>Buscando seus semestres no SIGAA…</Rotulo></View>
        )}
        {!carregando && erro && (
          <View style={s.estado}>
            <Text style={s.erro}>{erro}</Text>
            <Botao label="Tentar de novo" secundario onPress={onTentar} />
          </View>
        )}
        {!carregando && !erro && semestres && (
          <ScrollView style={{ maxHeight: 420 }}>
            <View style={s.grupo}>
              {semestres.semestres.map(({ semestre, turmas }, i) => {
                const sel = semestre === selecionado;
                const atual = semestre === semestres.atual;
                return (
                  <Pressable key={semestre} onPress={() => onEscolher(semestre)} accessibilityRole="radio" accessibilityState={{ checked: sel }}
                    accessibilityLabel={`${semestre}${atual ? ', semestre atual' : ''}, ${turmas.length} turmas`}
                    style={({ pressed }) => [s.item, i > 0 && s.divisor, pressed && { backgroundColor: colors.surfaceStrong }]}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={[s.sem, sel && { color: colors.primaryInk }]}>{semestre}</Text>
                      <Rotulo>{turmas.length} {turmas.length === 1 ? 'turma' : 'turmas'}{atual ? ' · semestre atual' : ''}</Rotulo>
                    </View>
                    {sel && <IconeCheck color={colors.primaryInk} />}
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}

const s = themed(() => ({
  fundo: { flex: 1, backgroundColor: colors.overlay },
  folha: { backgroundColor: colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 10, gap: 16 },
  alca: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: colors.line },
  titulo: { fontFamily: fonts.bold, fontSize: 22, color: colors.ink },
  estado: { alignItems: 'stretch', gap: 12, paddingVertical: 20 },
  erro: { fontFamily: fonts.semi, fontSize: 14, color: colors.danger, textAlign: 'center' },
  grupo: { backgroundColor: colors.surface, borderRadius: RAIO, overflow: 'hidden' },
  item: { flexDirection: 'row', alignItems: 'center', minHeight: 60, paddingHorizontal: 16, paddingVertical: 12 },
  divisor: { borderTopWidth: 1, borderTopColor: colors.line },
  sem: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink, ...tabular },
}));
