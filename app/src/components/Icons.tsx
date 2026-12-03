import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

type P = { color: string; size?: number };
const base = (color: string, size: number) => ({ width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: color, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const });

export const IconHome = ({ color, size = 22 }: P) => (
  <Svg {...base(color, size)}><Path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" /></Svg>
);
export const IconBook = ({ color, size = 22 }: P) => (
  <Svg {...base(color, size)}><Path d="M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2z" /><Path d="M4 21V5" /></Svg>
);
export const IconCheck = ({ color, size = 22 }: P) => (
  <Svg {...base(color, size)}><Rect x="4" y="4" width="16" height="16" rx="3" /><Path d="M8 12l3 3 5-6" /></Svg>
);
export const IconUser = ({ color, size = 22 }: P) => (
  <Svg {...base(color, size)}><Circle cx="12" cy="8" r="4" /><Path d="M4 21a8 8 0 0 1 16 0" /></Svg>
);
export const IconChart = ({ color, size = 22 }: P) => (
  <Svg {...base(color, size)}><Path d="M4 20V10" /><Path d="M10 20V4" /><Path d="M16 20v-8" /><Path d="M22 20H2" /></Svg>
);
export const IconCalendar = ({ color, size = 22 }: P) => (
  <Svg {...base(color, size)}><Rect x="3" y="5" width="18" height="16" rx="3" /><Path d="M3 10h18" /><Path d="M8 3v4" /><Path d="M16 3v4" /></Svg>
);
export const IconClock = ({ color, size = 22 }: P) => (
  <Svg {...base(color, size)}><Circle cx="12" cy="12" r="9" /><Path d="M12 7v5l3 2" /></Svg>
);
