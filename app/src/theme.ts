import { createContext, useContext } from 'react';
import { ImageStyle, StyleSheet, TextStyle, ViewStyle } from 'react-native';

// Paleta "caderno de campo": papel quase branco, tinta verde-escura e o verde da instituição usado com parcimônia
// (aba ativa, botão principal e o que está acontecendo agora). Âmbar só para prazos; tijolo só para risco.
const claro = {
  bg: '#F6F8F6',
  /** Fundo dos grupos (listas agrupadas, campos). */
  surface: '#E6EEE7',
  /** Linha pressionada / item selecionado dentro de um grupo. */
  surfaceStrong: '#D9E4DB',
  ink: '#14201A',
  muted: '#55655B',
  line: '#D5DED7',
  /** Verde dos preenchimentos (botão, ponto "agora", chave ligada). */
  primary: '#1F5B3A',
  onPrimary: '#F6F8F6',
  /** Verde de texto sobre o fundo e os grupos. */
  primaryInk: '#1F5B3A',
  amber: '#B7791F',
  danger: '#A4413A',
  dangerBg: '#F3E2DF',
  overlay: 'rgba(20, 32, 26, 0.45)',
};
const escuro: typeof claro = {
  bg: '#0F1512',
  surface: '#1A231E',
  surfaceStrong: '#243029',
  ink: '#E6EEE8',
  muted: '#98A89E',
  line: '#2B3730',
  primary: '#2F7A4F',
  onPrimary: '#F6F8F6',
  primaryInk: '#86CBA0',
  amber: '#D9A04A',
  danger: '#E08A80',
  dangerBg: '#3A2220',
  overlay: 'rgba(0, 0, 0, 0.6)',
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

/** Uma família só (Manrope); os números usam algarismos tabulares para as colunas de notas alinharem. */
export const fonts = {
  body: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
  semi: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
  display: 'Manrope_800ExtraBold',
};
export const tabular: TextStyle = { fontVariant: ['tabular-nums'] };
export const RAIO = 14;
