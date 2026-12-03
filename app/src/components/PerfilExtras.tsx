import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import { Card } from './ui';
import { emitirDocumento } from '../data/documentos';
import { TipoDocumento } from '../data/types';
import { colors, fonts, themed } from '../theme';

const DOCS: { id: TipoDocumento; nome: string; desc: string }[] = [
  { id: 'comprovante', nome: 'Comprovante de matrícula', desc: 'Gerado em PDF no seu aparelho' },
  { id: 'vinculo', nome: 'Declaração de vínculo', desc: 'PDF emitido pelo SIGAA' },
  { id: 'frequencia', nome: 'Atestado de frequência', desc: 'PDF emitido pelo SIGAA' },
];

export function Documentos() {
  const [fazendo, setFazendo] = useState<TipoDocumento | null>(null);
  const emitir = async (t: TipoDocumento) => {
    if (fazendo) return;
    setFazendo(t);
    try { await emitirDocumento(t); } catch (e) { Alert.alert('Não foi possível emitir', (e as Error).message); } finally { setFazendo(null); }
  };
  return (
    <Card>
      <Text style={s.titulo}>Documentos</Text>
      {DOCS.map((d) => (
        <Pressable key={d.id} onPress={() => emitir(d.id)} disabled={!!fazendo} accessibilityRole="button" accessibilityLabel={`Emitir ${d.nome}`} style={s.linha}>
          <View style={{ flex: 1 }}>
            <Text style={s.nome}>{d.nome}</Text>
            <Text style={s.meta}>{d.desc}</Text>
          </View>
          {fazendo === d.id ? <ActivityIndicator color={colors.accent} /> : <Text style={s.abrir}>Emitir</Text>}
        </Pressable>
      ))}
      <Text style={s.meta}>O histórico escolar não é liberado pelo IFC para emissão pelo aluno.</Text>
    </Card>
  );
}

const s = themed(() => ({
  titulo: { fontFamily: fonts.bold, fontSize: 18, color: colors.ink },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  nome: { fontFamily: fonts.bold, fontSize: 15, color: colors.ink },
  meta: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  abrir: { fontFamily: fonts.bold, fontSize: 14, color: colors.accent },
}));
