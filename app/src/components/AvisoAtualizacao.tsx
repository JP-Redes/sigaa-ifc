import { Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Atualizacao, VERSAO_APP } from '../data/atualizacao';
import { colors, fonts, RAIO, themed } from '../theme';
import { IconeAtualizar } from './Icons';
import { Botao, Rotulo } from './ui';

/** Folha que sobe de baixo avisando que há versão nova do app, com o link para baixar o APK. */
export function AvisoAtualizacao({ atualizacao, onBaixar, onAdiar }: { atualizacao: Atualizacao | null; onBaixar: () => void; onAdiar: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={!!atualizacao} transparent animationType="slide" onRequestClose={onAdiar} statusBarTranslucent>
      <Pressable style={s.fundo} onPress={onAdiar} accessibilityRole="button" accessibilityLabel="Fechar aviso de atualização" />
      <View style={[s.folha, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]} accessibilityViewIsModal>
        <View style={s.alca} />
        <View style={s.icone}><IconeAtualizar color={colors.primaryInk} size={26} /></View>
        <View style={{ gap: 6 }}>
          <Text style={s.titulo} accessibilityRole="header">Nova versão disponível</Text>
          <Text style={s.texto}>A versão {atualizacao?.versao} já pode ser baixada. Você está usando a {VERSAO_APP}.</Text>
        </View>
        {!!atualizacao?.notas.length && (
          <View style={s.notas}>
            {atualizacao.notas.map((n, i) => (
              <View key={i} style={s.nota}>
                <View style={s.marca} />
                <Text style={s.notaT}>{n}</Text>
              </View>
            ))}
          </View>
        )}
        <View style={{ gap: 8, marginTop: 4 }}>
          <Botao label="Baixar atualização" onPress={onBaixar} />
          <Pressable onPress={onAdiar} accessibilityRole="button" style={s.depois}><Text style={s.depoisT}>Agora não</Text></Pressable>
        </View>
        <Rotulo style={{ textAlign: 'center' }}>O download abre no navegador. Depois, toque no arquivo para instalar por cima; seus dados continuam.</Rotulo>
      </View>
    </Modal>
  );
}

const s = themed(() => ({
  fundo: { flex: 1, backgroundColor: colors.overlay },
  folha: { backgroundColor: colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 24, paddingTop: 10, gap: 18 },
  alca: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: colors.line },
  icone: { width: 52, height: 52, borderRadius: RAIO, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  titulo: { fontFamily: fonts.bold, fontSize: 22, color: colors.ink },
  texto: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 22, color: colors.muted },
  notas: { backgroundColor: colors.surface, borderRadius: RAIO, padding: 16, gap: 10 },
  nota: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  marca: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.primary, marginTop: 8 },
  notaT: { flex: 1, fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: colors.ink },
  depois: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  depoisT: { fontFamily: fonts.semi, fontSize: 15, color: colors.muted },
}));
