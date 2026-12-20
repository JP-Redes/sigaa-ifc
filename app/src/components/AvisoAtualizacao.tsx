import { Linking, Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Atualizacao, paginaDaVersao, VERSAO_APP } from '../data/atualizacao';
import { colors, fonts, RAIO, themed } from '../theme';
import { IconeAtualizar, IconeCheck } from './Icons';
import { Botao, Rotulo } from './ui';

/** Folha que sobe de baixo avisando que há versão nova do app, com as novidades e o link para baixar o APK. */
export function AvisoAtualizacao({ atualizacao, onBaixar, onAdiar }: { atualizacao: Atualizacao | null; onBaixar: () => void; onAdiar: () => void }) {
  return (
    <Folha visivel={!!atualizacao} onFechar={onAdiar} rotuloFechar="Fechar aviso de atualização">
      <View style={s.icone}><IconeAtualizar color={colors.primaryInk} size={26} /></View>
      <View style={{ gap: 6 }}>
        <Text style={s.titulo} accessibilityRole="header">Nova versão disponível</Text>
        <Text style={s.texto}>A versão {atualizacao?.versao} já pode ser baixada. Você está usando a {VERSAO_APP}.</Text>
      </View>
      {!!atualizacao && <ListaNotas notas={atualizacao.notas} versao={atualizacao.versao} />}
      <View style={{ gap: 8, marginTop: 4 }}>
        <Botao label="Baixar atualização" onPress={onBaixar} />
        <Pressable onPress={onAdiar} accessibilityRole="button" style={s.depois}><Text style={s.depoisT}>Agora não</Text></Pressable>
      </View>
      <Rotulo style={{ textAlign: 'center' }}>O download abre no navegador. Depois, toque no arquivo para instalar por cima; seus dados continuam.</Rotulo>
    </Folha>
  );
}

/** O que mudou nesta versão: aparece uma vez depois de atualizar e quando o aluno toca em "Novidades" no Perfil. */
export function NovidadesVersao({ notas, onFechar }: { notas: string[] | null; onFechar: () => void }) {
  return (
    <Folha visivel={!!notas} onFechar={onFechar} rotuloFechar="Fechar novidades">
      <View style={s.icone}><IconeCheck color={colors.primaryInk} size={26} /></View>
      <View style={{ gap: 6 }}>
        <Text style={s.titulo} accessibilityRole="header">Novidades da versão {VERSAO_APP}</Text>
        <Text style={s.texto}>O que mudou no app desde a versão anterior.</Text>
      </View>
      {!!notas && <ListaNotas notas={notas} versao={VERSAO_APP} />}
      <Botao label="Entendi" onPress={onFechar} style={{ marginTop: 4 }} />
    </Folha>
  );
}

function Folha({ visivel, onFechar, rotuloFechar, children }: { visivel: boolean; onFechar: () => void; rotuloFechar: string; children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visivel} transparent animationType="slide" onRequestClose={onFechar} statusBarTranslucent>
      <Pressable style={s.fundo} onPress={onFechar} accessibilityRole="button" accessibilityLabel={rotuloFechar} />
      <View style={[s.folha, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]} accessibilityViewIsModal>
        <View style={s.alca} />
        {children}
      </View>
    </Modal>
  );
}

/** Novidades em lista ("**trecho**" vira negrito) e o link para a página da versão. */
function ListaNotas({ notas, versao }: { notas: string[]; versao: string }) {
  return (
    <View style={{ gap: 10 }}>
      {notas.length > 0 && (
        <View style={s.notas}>
          {notas.map((n, i) => (
            <View key={i} style={s.nota}>
              <View style={s.marca} />
              {/* "**texto**" em qualquer ponto vira negrito (as partes ímpares do split) */}
              <Text style={s.notaT}>{n.split(/\*\*(.+?)\*\*/).map((p, j) => (j % 2 ? <Text key={j} style={s.notaTitulo}>{p}</Text> : p))}</Text>
            </View>
          ))}
        </View>
      )}
      <Pressable onPress={() => Linking.openURL(paginaDaVersao(versao)).catch(() => {})} accessibilityRole="link" style={s.link}>
        <Text style={s.linkT}>Ver tudo o que mudou na versão {versao}</Text>
      </Pressable>
    </View>
  );
}

const s = themed(() => ({
  fundo: { flex: 1, backgroundColor: colors.overlay },
  folha: { backgroundColor: colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 24, paddingTop: 10, gap: 18 },
  alca: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: colors.line },
  icone: { width: 52, height: 52, borderRadius: RAIO, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  titulo: { fontFamily: fonts.bold, fontSize: 22, color: colors.ink },
  texto: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 22, color: colors.muted },
  notas: { backgroundColor: colors.surface, borderRadius: RAIO, padding: 16, gap: 12 },
  nota: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  marca: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.primary, marginTop: 8 },
  notaT: { flex: 1, fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: colors.ink },
  notaTitulo: { fontFamily: fonts.bold },
  link: { minHeight: 36, justifyContent: 'center', alignSelf: 'flex-start' },
  linkT: { fontFamily: fonts.semi, fontSize: 14, color: colors.primaryInk, textDecorationLine: 'underline' },
  depois: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  depoisT: { fontFamily: fonts.semi, fontSize: 15, color: colors.muted },
}));
