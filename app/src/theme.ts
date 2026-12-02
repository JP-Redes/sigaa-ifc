import { createContext, useContext } from 'react';
import { ImageStyle, StyleSheet, TextStyle, ViewStyle } from 'react-native';

const claro = {
  bg: '#F4F6F3', card: '#FFFFFF', ink: '#11231A', muted: '#5B6B62', accent: '#17713D', deep: '#12301F',
  line: '#DCE3DD', chip: '#E3E9E4', warnBg: '#FFF4D6', dangerBg: '#FBE3DC', dangerInk: '#8A2A12', onDeepMuted: '#BFE3CB',
};
const escuro: typeof claro = {
  bg: '#0E1512', card: '#18221C', ink: '#E8F0EA', muted: '#9DB0A4', accent: '#238A50', deep: '#1C3B2A',
  line: '#2A372F', chip: '#26332B', warnBg: '#3A3216', dangerBg: '#3D211A', dangerInk: '#F2B3A2', onDeepMuted: '#BFE3CB',
};

/** Objeto único e mutável: trocar o tema copia a paleta para cá e os estilos são refeitos no próximo render. */
export const colors = { ...claro };
let versao = 0;
export function aplicarTema(modoEscuro: boolean) {
  Object.assign(colors, modoEscuro ? escuro : claro);
  versao++;
}

/** Como StyleSheet.create, mas refeito quando o tema muda (os estilos leem `colors` na hora). */
export function themed<T extends { [K in keyof T]: ViewStyle | TextStyle | ImageStyle }>(fn: () => T): T {
  let v = -1;
  let cache: T;
  return new Proxy({} as T, {
    get(_, k) {
      if (v !== versao) { cache = StyleSheet.create(fn()); v = versao; }
      return (cache as any)[k];
    },
  });
}

export const TemaContext = createContext<{ escuro: boolean; alternar: () => void }>({ escuro: false, alternar: () => {} });
export const useTema = () => useContext(TemaContext);

export const fonts = {
  body: 'Inter_400Regular',
  semi: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  display: 'SpaceGrotesk_700Bold',
};
