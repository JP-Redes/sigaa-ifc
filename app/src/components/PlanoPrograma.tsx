import React, { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Card } from './ui';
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
    setAba(a);
    if (extras || carregando) return;
    setCarregando(true); setErro(null);
    carregarExtras(turmaId).then(setExtras).catch((e: Error) => setErro(e.message)).finally(() => setCarregando(false));
  };

  const p = extras?.plano, g = extras?.programa;
  return (
    <View style={{ gap: 12 }}>
      <View style={s.abas}>
        {(['plano', 'programa'] as Aba[]).map((a) => (
          <Pressable key={a} onPress={() => abrir(a)} accessibilityRole="button" accessibilityState={{ expanded: aba === a }} style={[s.aba, aba === a && s.abaOn]}>
            <Text style={[s.abaT, aba === a && s.abaOnT]}>{a === 'plano' ? 'Plano de ensino' : 'Programa'}</Text>
          </Pressable>
        ))}
      </View>
      {aba && carregando && <ActivityIndicator color={colors.accent} />}
      {aba && erro && <Card><Text style={s.meta}>{erro}</Text></Card>}
      {aba === 'plano' && p && (
        <>
          {!!p.metodologia && <Bloco titulo="Metodologia" texto={p.metodologia} />}
          {!!p.avaliacao && <Bloco titulo="Como será avaliado" texto={p.avaliacao} />}
          {!!p.atendimento && <Bloco titulo="Atendimento ao aluno" texto={p.atendimento} />}
          {p.avaliacoes.length > 0 && (
            <Card>
              <Text style={s.titulo}>Datas de avaliação</Text>
              {p.avaliacoes.map((a, i) => <Text key={i} style={s.texto}><Text style={s.forte}>{a.data} · </Text>{a.descricao}</Text>)}
            </Card>
          )}
          {p.cronograma.length > 0 && (
            <Card>
              <Text style={s.titulo}>Cronograma de aulas</Text>
              {p.cronograma.map((c, i) => <Text key={i} style={s.texto}><Text style={s.forte}>{c.inicio.slice(0, 5)} · </Text>{c.descricao}</Text>)}
            </Card>
          )}
          {(p.basicas.length > 0 || p.complementares.length > 0) && (
            <Card>
              {p.basicas.length > 0 && <Text style={s.titulo}>Referências básicas</Text>}
              {p.basicas.map((r, i) => <Text key={`b${i}`} style={s.texto}>{r.descricao}</Text>)}
              {p.complementares.length > 0 && <Text style={[s.titulo, { marginTop: 8 }]}>Referências complementares</Text>}
              {p.complementares.map((r, i) => <Text key={`c${i}`} style={s.texto}>{r.descricao}</Text>)}
            </Card>
          )}
          {!p.metodologia && !p.cronograma.length && !p.avaliacoes.length && <Card><Text style={s.meta}>O professor ainda não publicou o plano de ensino.</Text></Card>}
        </>
      )}
      {aba === 'programa' && g && (
        <>
          <Card>
            {!!g.componente && <Text style={s.titulo}>{g.componente}</Text>}
            <Text style={s.meta}>{[g.cargaHoraria, g.modalidade, g.periodo && `Período ${g.periodo}`].filter(Boolean).join(' · ')}</Text>
          </Card>
          {!!g.ementa && <Bloco titulo="Ementa" texto={g.ementa} />}
          {!!g.objetivos && <Bloco titulo="Objetivos" texto={g.objetivos} />}
          {!!g.conteudo && <Bloco titulo="Conteúdo" texto={g.conteudo} />}
        </>
      )}
    </View>
  );
}

const Bloco = ({ titulo, texto }: { titulo: string; texto: string }) => (
  <Card><Text style={s.titulo}>{titulo}</Text><Text style={s.texto}>{texto}</Text></Card>
);

const s = themed(() => ({
  abas: { flexDirection: 'row', gap: 8 },
  aba: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: colors.chip, justifyContent: 'center' },
  abaOn: { backgroundColor: colors.accent },
  abaT: { fontFamily: fonts.semi, fontSize: 14, color: colors.ink },
  abaOnT: { color: '#fff' },
  titulo: { fontFamily: fonts.bold, fontSize: 15, color: colors.ink },
  texto: { fontFamily: fonts.body, fontSize: 14, color: colors.ink, lineHeight: 21 },
  forte: { fontFamily: fonts.bold },
  meta: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
}));
