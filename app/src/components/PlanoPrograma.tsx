import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Chip, Grupo, Vazio } from './ui';
import { carregarExtras } from '../data/api';
import { TurmaExtras } from '../data/types';
import { colors, fonts, themed } from '../theme';

type Aba = 'plano' | 'programa';

/** Plano de ensino e programa da turma: carregados só quando o aluno abre (cada um é uma ida ao SIGAA). */
export function PlanoPrograma({ turmaId }: { turmaId: string }) {
  const [aba, setAba] = useState<Aba | null>(null);
  const [extras, setExtras] = useState<TurmaExtras | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);

  const abrir = (a: Aba) => {
    if (aba === a) { setAba(null); return; }
    setAba(a); setErro(null);
    if (extras?.[a] || carregando) return;
    setCarregando(true);
    carregarExtras(turmaId).then(setExtras).catch((e: Error) => setErro(e.message)).finally(() => setCarregando(false));
  };

  const p = extras?.plano, g = extras?.programa;
  return (
    <View style={{ gap: 12 }}>
      <View style={s.abas}>
        {(['plano', 'programa'] as Aba[]).map((a) => (
          <Chip key={a} label={a === 'plano' ? 'Plano de ensino' : 'Programa da disciplina'} ativo={aba === a} onPress={() => abrir(a)} />
        ))}
      </View>
      {!aba && <Vazio texto="Escolha o que ver. Cada um é buscado no SIGAA na hora." />}
      {aba && carregando && <ActivityIndicator color={colors.primaryInk} style={{ paddingVertical: 24 }} />}
      {aba && erro && <Vazio texto={erro} />}
      {aba && !carregando && !erro && extras && !extras[aba] && <Vazio texto="O SIGAA não mostrou esta parte agora. Toque de novo para tentar outra vez." />}
      {aba === 'plano' && p && (
        <>
          {!!p.metodologia && <Bloco titulo="Metodologia" texto={p.metodologia} />}
          {!!p.avaliacao && <Bloco titulo="Como será avaliado" texto={p.avaliacao} />}
          {!!p.atendimento && <Bloco titulo="Atendimento ao aluno" texto={p.atendimento} />}
          {p.avaliacoes.length > 0 && (
            <Grupo><View style={s.bloco}>
              <Text style={s.titulo}>Datas de avaliação</Text>
              {p.avaliacoes.map((a, i) => <Text key={i} style={s.texto}><Text style={s.forte}>{a.data} · </Text>{a.descricao}</Text>)}
            </View></Grupo>
          )}
          {p.cronograma.length > 0 && (
            <Grupo><View style={s.bloco}>
              <Text style={s.titulo}>Cronograma de aulas</Text>
              {p.cronograma.map((c, i) => <Text key={i} style={s.texto}><Text style={s.forte}>{c.inicio.slice(0, 5)} · </Text>{c.descricao}</Text>)}
            </View></Grupo>
          )}
          {(p.basicas.length > 0 || p.complementares.length > 0) && (
            <Grupo><View style={s.bloco}>
              {p.basicas.length > 0 && <Text style={s.titulo}>Referências básicas</Text>}
              {p.basicas.map((r, i) => <Text key={`b${i}`} style={s.texto}>{r.descricao}</Text>)}
              {p.complementares.length > 0 && <Text style={[s.titulo, { marginTop: 8 }]}>Referências complementares</Text>}
              {p.complementares.map((r, i) => <Text key={`c${i}`} style={s.texto}>{r.descricao}</Text>)}
            </View></Grupo>
          )}
          {!p.metodologia && !p.cronograma.length && !p.avaliacoes.length && <Vazio texto="O professor ainda não publicou o plano de ensino." />}
        </>
      )}
      {aba === 'programa' && g && (
        <>
          <Grupo><View style={s.bloco}>
            {!!g.componente && <Text style={s.titulo}>{g.componente}</Text>}
            <Text style={s.meta}>{[g.cargaHoraria, g.modalidade, g.periodo && `Período ${g.periodo}`].filter(Boolean).join(' · ')}</Text>
          </View></Grupo>
          {!!g.ementa && <Bloco titulo="Ementa" texto={g.ementa} />}
          {!!g.objetivos && <Bloco titulo="Objetivos" texto={g.objetivos} />}
          {!!g.conteudo && <Bloco titulo="Conteúdo" texto={g.conteudo} />}
        </>
      )}
    </View>
  );
}

const Bloco = ({ titulo, texto }: { titulo: string; texto: string }) => (
  <Grupo><View style={s.bloco}><Text style={s.titulo}>{titulo}</Text><Text style={s.texto}>{texto}</Text></View></Grupo>
);

const s = themed(() => ({
  abas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bloco: { padding: 16, gap: 6 },
  titulo: { fontFamily: fonts.bold, fontSize: 15, color: colors.ink },
  texto: { fontFamily: fonts.body, fontSize: 15, color: colors.ink, lineHeight: 23 },
  forte: { fontFamily: fonts.semi },
  meta: { fontFamily: fonts.medium, fontSize: 13, color: colors.muted },
}));
