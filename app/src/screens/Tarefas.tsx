import { Text, View } from 'react-native';
import { Grupo, Linha, PontoPrazo, Prazo, Rotulo, Titulo, Vazio, Voltar } from '../components/ui';
import { Dados } from '../data/types';
import { colors, fonts, themed } from '../theme';

export default function Tarefas({ dados, voltar, abrirTurma }: { dados: Dados; voltar: () => void; abrirTurma: (id: string) => void }) {
  return (
    <View style={{ gap: 20 }}>
      <View style={{ gap: 4 }}>
        <Voltar label="Início" onPress={voltar} />
        <Titulo>Atividades</Titulo>
        <Rotulo>Tarefas e avaliações com prazo nas suas turmas.</Rotulo>
      </View>
      {!dados.tarefas.length && <Vazio texto="Nenhuma atividade com prazo agora." />}
      {dados.tarefas.length > 0 && (
        <Grupo>
          {dados.tarefas.map((t) => (
            <Linha key={t.id} onPress={() => abrirTurma(t.turmaId)} rotuloA11y={`${t.nome}, ${t.turma}, prazo ${t.prazo}`}>
              <PontoPrazo />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={s.nome}>{t.nome}</Text>
                <Rotulo numberOfLines={2}>{t.turma}</Rotulo>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 3 }}>
                <Prazo>{t.prazo}</Prazo>
                <Rotulo>{t.tipo}</Rotulo>
              </View>
            </Linha>
          ))}
        </Grupo>
      )}
    </View>
  );
}

const s = themed(() => ({
  nome: { fontFamily: fonts.semi, fontSize: 15, color: colors.ink },
}));
