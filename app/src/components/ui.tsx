// Peças de interface comuns a todas as telas, no modelo do redesenho (Sleek): grupos com divisórias finas em vez de
// pilhas de cartões, números grandes com algarismos tabulares, chips com contorno e controle segmentado em pílula.
import React from 'react';
import { ActivityIndicator, Pressable, StyleProp, Text, TextStyle, View, ViewStyle } from 'react-native';
import { colors, fonts, RAIO, tabular, themed } from '../theme';
import { IconeCaretBaixo, IconeCaretEsq } from './Icons';
import { BarraAnimada, Toque } from './anim';

export const Titulo = ({ children }: { children: React.ReactNode }) => (
  <Text style={s.titulo} accessibilityRole="header">{children}</Text>
);

/** Texto pequeno e discreto (rótulos e linhas de apoio). */
export const Rotulo = ({ children, style, numberOfLines }: { children: React.ReactNode; style?: StyleProp<TextStyle>; numberOfLines?: number }) => (
  <Text style={[s.rotulo, style]} numberOfLines={numberOfLines}>{children}</Text>
);

/** Título de seção com uma ação opcional à direita ("Ver todas", "Turno noite"). */
export function Secao({ titulo, direita, onDireita, children, style }: {
  titulo: string; direita?: string; onDireita?: () => void; children?: React.ReactNode; style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ gap: 10 }, style]}>
      <View style={s.secaoCab}>
        <Text style={s.secao} accessibilityRole="header">{titulo}</Text>
        {!!direita && (onDireita
          ? <Pressable onPress={onDireita} accessibilityRole="button" hitSlop={12}><Text style={s.secaoAcao}>{direita}</Text></Pressable>
          : <Text style={s.rotulo}>{direita}</Text>)}
      </View>
      {children}
    </View>
  );
}

/** Lista agrupada: fundo sálvia, cantos arredondados, linhas separadas por um fio. */
export function Grupo({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const filhos = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={[s.grupo, style]}>
      {filhos.map((c, i) => <View key={i} style={i > 0 ? s.divisor : undefined}>{c}</View>)}
    </View>
  );
}

/** Linha de um grupo; tocável quando recebe `onPress`. */
export function Linha({ children, onPress, style, rotuloA11y, disabled }: {
  children: React.ReactNode; onPress?: () => void; style?: StyleProp<ViewStyle>; rotuloA11y?: string; disabled?: boolean;
}) {
  if (!onPress) return <View style={[s.linha, style]}>{children}</View>;
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={rotuloA11y}
      style={({ pressed }) => [s.linha, pressed && { backgroundColor: colors.surfaceStrong }, style]}>
      {children}
    </Pressable>
  );
}

/** Par rótulo/valor numa linha de grupo (Notas da turma, por exemplo). */
export const Par = ({ rotulo, valor, vazio = 'Sem nota' }: { rotulo: string; valor?: string; vazio?: string }) => (
  <Linha style={{ justifyContent: 'space-between' }}>
    <Text style={s.parRotulo}>{rotulo}</Text>
    {valor ? <Text style={s.parValor}>{valor}</Text> : <Text style={s.rotulo}>{vazio}</Text>}
  </Linha>
);

/** Chip com contorno (seletor de semestre, filtros). */
export const Chip = ({ label, onPress, seta, ativo, rotuloA11y }: { label: string; onPress: () => void; seta?: boolean; ativo?: boolean; rotuloA11y?: string }) => (
  <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={rotuloA11y} accessibilityState={ativo === undefined ? undefined : { selected: ativo }}
    style={({ pressed }) => [s.chip, ativo && s.chipAtivo, pressed && !ativo && { backgroundColor: colors.surface }]} hitSlop={4}>
    <Text style={[s.chipT, ativo && s.chipAtivoT]}>{label}</Text>
    {seta && <IconeCaretBaixo color={colors.muted} size={16} />}
  </Pressable>
);

/** "‹ Turmas": volta para a tela anterior. */
export const Voltar = ({ label, onPress }: { label: string; onPress: () => void }) => (
  <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Voltar para ${label}`} hitSlop={10} style={s.voltar}>
    <IconeCaretEsq color={colors.muted} size={20} />
    <Text style={s.voltarT}>{label}</Text>
  </Pressable>
);

/** Controle segmentado em pílula ("Notas | Frequência"). */
export function Segmentado<T extends string>({ opcoes, valor, onChange }: { opcoes: { id: T; label: string }[]; valor: T; onChange: (v: T) => void }) {
  return (
    <View style={s.seg} accessibilityRole="tablist">
      {opcoes.map((o) => {
        const sel = o.id === valor;
        return (
          <Pressable key={o.id} onPress={() => onChange(o.id)} accessibilityRole="tab" accessibilityState={{ selected: sel }} style={[s.segItem, sel && s.segSel]}>
            <Text style={[s.segT, sel && s.segSelT]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Número grande com rótulo em cima (média de conclusão, IRA, frequência). */
export const Numero = ({ rotulo, valor, cor, tamanho = 44 }: { rotulo?: string; valor: string; cor?: string; tamanho?: number }) => (
  <View>
    {!!rotulo && <Text style={s.rotulo}>{rotulo}</Text>}
    <Text style={[s.numero, { fontSize: tamanho, lineHeight: Math.round(tamanho * 1.15) }, cor ? { color: cor } : null]}>{valor}</Text>
  </View>
);

/** Barra fina de presença com o traço dos 75% (o mínimo do IFC). */
export function BarraPresenca({ pct, style }: { pct: number; style?: StyleProp<ViewStyle> }) {
  const risco = pct > 0 && pct < 75;
  return (
    <View style={[s.trilho, style]} accessibilityLabel={`${Math.round(pct)}% de presença, mínimo 75%`}>
      <BarraAnimada pct={pct} cor={risco ? colors.danger : colors.ink} style={s.preenchido} />
      <View style={s.traco} />
    </View>
  );
}

/** Data de prazo com o sublinhado âmbar. */
export const Prazo = ({ children }: { children: React.ReactNode }) => (
  <View style={{ alignSelf: 'flex-end' }}>
    <Text style={s.prazo}>{children}</Text>
    <View style={s.prazoTraco} />
  </View>
);
export const PontoPrazo = () => <View style={s.pontoPrazo} />;

/** Botão principal (verde, largura total) e o secundário com contorno. */
export function Botao({ label, onPress, carregando, secundario, perigo, disabled, style }: {
  label: string; onPress: () => void; carregando?: boolean; secundario?: boolean; perigo?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>;
}) {
  return (
    <Toque onPress={onPress} disabled={disabled || carregando} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ busy: !!carregando, disabled: !!disabled }}
      style={[s.btn, secundario ? s.btnSec : s.btnPrim, (disabled || carregando) && { opacity: 0.6 }, style]}>
      {carregando
        ? <ActivityIndicator color={secundario ? colors.ink : colors.onPrimary} />
        : <Text style={[s.btnT, { color: secundario ? (perigo ? colors.danger : colors.ink) : colors.onPrimary }]}>{label}</Text>}
    </Toque>
  );
}

/** Iniciais de um nome: "MARIA SOUZA LIMA" -> "MS" (ignora "de", "da"...). */
export const iniciais = (nome: string) => nome.split(/\s+/).filter((p) => p.length > 2).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('');

/** Avatar com iniciais. */
export const Iniciais = ({ nome, tamanho = 44 }: { nome: string; tamanho?: number }) => (
  <View style={[s.avatar, { width: tamanho, height: tamanho, borderRadius: tamanho / 2 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Text style={[s.avatarT, { fontSize: Math.round(tamanho * 0.34) }]}>{iniciais(nome)}</Text>
  </View>
);

/** Mensagem de estado vazio ou de erro dentro de um grupo. */
export const Vazio = ({ texto }: { texto: string }) => (
  <Grupo><Linha><Text style={[s.rotulo, { flex: 1 }]}>{texto}</Text></Linha></Grupo>
);

const s = themed(() => ({
  titulo: { fontFamily: fonts.bold, fontSize: 28, letterSpacing: -0.3, color: colors.ink },
  rotulo: { fontFamily: fonts.medium, fontSize: 13, color: colors.muted },
  secaoCab: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  secao: { flex: 1, fontFamily: fonts.bold, fontSize: 18, color: colors.ink },
  secaoAcao: { fontFamily: fonts.semi, fontSize: 13, color: colors.muted },
  grupo: { backgroundColor: colors.surface, borderRadius: RAIO, overflow: 'hidden' },
  divisor: { borderTopWidth: 1, borderTopColor: colors.line },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14, minHeight: 52 },
  parRotulo: { fontFamily: fonts.medium, fontSize: 15, color: colors.ink },
  parValor: { fontFamily: fonts.display, fontSize: 18, color: colors.ink, ...tabular },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: colors.line, alignSelf: 'flex-start' },
  chipAtivo: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipT: { fontFamily: fonts.medium, fontSize: 13, color: colors.muted, ...tabular },
  chipAtivoT: { color: colors.onPrimary },
  voltar: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', minHeight: 44 },
  voltarT: { fontFamily: fonts.medium, fontSize: 15, color: colors.muted },
  seg: { flexDirection: 'row', padding: 3, borderRadius: 999, backgroundColor: colors.surface },
  segItem: { flex: 1, minHeight: 40, borderRadius: 999, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'transparent' },
  segSel: { backgroundColor: colors.bg, borderColor: colors.line },
  segT: { fontFamily: fonts.medium, fontSize: 14, color: colors.muted },
  segSelT: { color: colors.ink, fontFamily: fonts.semi },
  numero: { fontFamily: fonts.display, letterSpacing: -0.8, color: colors.ink, ...tabular },
  trilho: { height: 4, borderRadius: 2, backgroundColor: colors.line, justifyContent: 'center' },
  preenchido: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 2 },
  traco: { position: 'absolute', left: '75%', top: -4, height: 12, width: 1.5, backgroundColor: colors.ink },
  prazo: { fontFamily: fonts.semi, fontSize: 13, color: colors.ink, ...tabular },
  prazoTraco: { height: 3, borderRadius: 2, backgroundColor: colors.amber, opacity: 0.85, marginTop: 1 },
  pontoPrazo: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.amber },
  btn: { minHeight: 52, borderRadius: RAIO, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  btnPrim: { backgroundColor: colors.primary },
  btnSec: { borderWidth: 1, borderColor: colors.line },
  btnT: { fontFamily: fonts.semi, fontSize: 15 },
  avatar: { backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  avatarT: { fontFamily: fonts.bold, color: colors.primaryInk },
}));
