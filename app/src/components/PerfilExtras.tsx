import { useState } from 'react';
import { ActivityIndicator, Alert, Text, View } from 'react-native';
import { Grupo, Linha, Rotulo, Secao } from './ui';
import { IconeBaixar, IconePdf } from './Icons';
import { emitirDocumento } from '../data/documentos';
import { TipoDocumento } from '../data/types';
import { colors, fonts, themed } from '../theme';

const DOCS: { id: TipoDocumento; nome: string; desc: string }[] = [
  { id: 'vinculo', nome: 'Declaração de vínculo', desc: 'PDF emitido pelo SIGAA' },
  { id: 'frequencia', nome: 'Atestado de frequência', desc: 'PDF emitido pelo SIGAA' },
  { id: 'comprovante', nome: 'Comprovante de matrícula', desc: 'PDF gerado no seu aparelho' },
];

export function Documentos() {
  const [fazendo, setFazendo] = useState<TipoDocumento | null>(null);
  const emitir = async (t: TipoDocumento) => {
    if (fazendo) return;
    setFazendo(t);
    try { await emitirDocumento(t); } catch (e) { Alert.alert('Não foi possível emitir', (e as Error).message); } finally { setFazendo(null); }
  };
  return (
    <Secao titulo="Documentos">
      <Grupo>
        {DOCS.map((d) => (
          <Linha key={d.id} onPress={() => emitir(d.id)} disabled={!!fazendo} rotuloA11y={`Emitir ${d.nome}`}>
            <IconePdf color={colors.muted} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.nome}>{d.nome}</Text>
              <Rotulo>{d.desc}</Rotulo>
            </View>
            {fazendo === d.id ? <ActivityIndicator color={colors.primaryInk} /> : <IconeBaixar color={colors.muted} size={20} />}
          </Linha>
        ))}
      </Grupo>
      <Rotulo style={{ paddingHorizontal: 4 }}>O histórico escolar não é liberado pelo IFC para emissão pelo aluno.</Rotulo>
    </Secao>
  );
}

const s = themed(() => ({
  nome: { fontFamily: fonts.semi, fontSize: 15, color: colors.ink },
}));
