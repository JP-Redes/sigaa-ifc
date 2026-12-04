// Animações do app com a API Animated do próprio React Native (sem biblioteca nativa extra).
// Todas respeitam "Remover animações" do Android/iOS: com o movimento reduzido, tudo aparece direto.
import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';

/** O aparelho pediu menos movimento? Lido uma vez ao abrir e atualizado se a pessoa mudar a configuração. */
let reduzido = false;
AccessibilityInfo.isReduceMotionEnabled().then((v) => { reduzido = v; }).catch(() => {});
AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => { reduzido = v; });

const SAIDA = Easing.out(Easing.cubic);

/** Atraso em cascata para listas: cada item entra um pouco depois do anterior (no máximo ~0,3 s). */
export const cascata = (i: number) => Math.min(i, 8) * 40;

/** Aparece subindo e clareando. Troque a `key` para repetir a entrada (ex.: ao trocar de tela). */
export function Entrada({ children, atraso = 0, deslocamento = 12, style }: {
  children: React.ReactNode; atraso?: number; deslocamento?: number; style?: StyleProp<ViewStyle>;
}) {
  const v = useRef(new Animated.Value(reduzido ? 1 : 0)).current;
  useEffect(() => {
    if (reduzido) { v.setValue(1); return; }
    const a = Animated.timing(v, { toValue: 1, duration: 280, delay: atraso, easing: SAIDA, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [v, atraso]);
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [deslocamento, 0] });
  return <Animated.View style={[style, { opacity: v, transform: [{ translateY }] }]}>{children}</Animated.View>;
}

const PressableAnimado = Animated.createAnimatedComponent(Pressable);

/** Pressable que "afunda" um pouco ao toque, com mola na volta. Mesmas props do Pressable (style sem função). */
export function Toque({ style, onPressIn, onPressOut, escala = 0.97, ...props }: Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>; escala?: number;
}) {
  const s = useRef(new Animated.Value(1)).current;
  const ir = (para: number) => {
    if (reduzido) return;
    Animated.spring(s, { toValue: para, useNativeDriver: true, speed: 40, bounciness: para === 1 ? 6 : 0 }).start();
  };
  return (
    <PressableAnimado
      {...props}
      onPressIn={(e) => { ir(escala); onPressIn?.(e); }}
      onPressOut={(e) => { ir(1); onPressOut?.(e); }}
      style={[style, { transform: [{ scale: s }] }]}
    />
  );
}

/** Barra de progresso que enche até `pct` (0–100) ao aparecer e quando o valor muda. */
export function BarraAnimada({ pct, cor, style }: { pct: number; cor: string; style?: StyleProp<ViewStyle> }) {
  const alvo = Math.max(0, Math.min(100, pct));
  const v = useRef(new Animated.Value(reduzido ? alvo : 0)).current;
  useEffect(() => {
    if (reduzido) { v.setValue(alvo); return; }
    // largura não roda no driver nativo; a barra é pequena, então o custo é desprezível
    const a = Animated.timing(v, { toValue: alvo, duration: 600, delay: 120, easing: SAIDA, useNativeDriver: false });
    a.start();
    return () => a.stop();
  }, [v, alvo]);
  const width = v.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] });
  return <Animated.View style={[style, { width, backgroundColor: cor }]} />;
}

/** Sacode na horizontal (erro de login, por exemplo). Chame `sacudir()` para disparar. */
export function useSacudir() {
  const x = useRef(new Animated.Value(0)).current;
  const sacudir = () => {
    if (reduzido) return;
    x.setValue(0);
    Animated.sequence([10, -10, 7, -7, 3, 0].map((toValue) => Animated.timing(x, { toValue, duration: 45, useNativeDriver: true }))).start();
  };
  return { estilo: { transform: [{ translateX: x }] }, sacudir };
}

/** Escala suave entre dois estados (ícone da aba ativa, por exemplo). */
export function useEscalaAtiva(ativo: boolean, maior = 1.12) {
  const v = useRef(new Animated.Value(ativo ? maior : 1)).current;
  useEffect(() => {
    if (reduzido) { v.setValue(ativo ? maior : 1); return; }
    Animated.spring(v, { toValue: ativo ? maior : 1, useNativeDriver: true, speed: 18, bounciness: 10 }).start();
  }, [ativo, maior, v]);
  return v;
}
