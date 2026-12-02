import React from 'react';
import { Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { colors, fonts, themed } from '../theme';

export const Title = ({ children }: { children: React.ReactNode }) => (
  <Text style={s.title}>{children}</Text>
);

export const Card = ({ children, style }: { children: React.ReactNode; style?: ViewStyle }) => (
  <View style={[s.card, style]}>{children}</View>
);

export const Stat = ({ label, value }: { label: string; value: string }) => (
  <Card style={{ flex: 1 }}>
    <Text style={s.muted}>{label}</Text>
    <Text style={s.stat}>{value}</Text>
  </Card>
);

export const Row = ({ label, value }: { label: string; value: string }) => (
  <View style={s.row}>
    <Text style={s.rowLabel}>{label}</Text>
    <Text style={s.rowValue}>{value}</Text>
  </View>
);

export const Chip = ({ label, onPress }: { label: string; onPress: () => void }) => (
  <Pressable onPress={onPress} accessibilityRole="button" style={s.chip}>
    <Text style={s.chipText}>{label}</Text>
  </Pressable>
);

const s = themed(() => ({
  title: { fontFamily: fonts.display, fontSize: 26, color: colors.ink },
  card: { backgroundColor: colors.card, borderRadius: 20, padding: 16, gap: 6 },
  muted: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  stat: { fontFamily: fonts.display, fontSize: 26, color: colors.ink, marginTop: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  rowLabel: { fontFamily: fonts.body, fontSize: 14, color: colors.muted },
  rowValue: { fontFamily: fonts.bold, fontSize: 14, color: colors.ink, flexShrink: 1, textAlign: 'right' },
  chip: { alignSelf: 'flex-start', minHeight: 44, paddingHorizontal: 16, justifyContent: 'center', borderRadius: 999, backgroundColor: colors.chip },
  chipText: { fontFamily: fonts.semi, fontSize: 14, color: colors.ink },
}));
