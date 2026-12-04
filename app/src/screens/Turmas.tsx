import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import { Card, Chip, Row, Title } from '../components/ui';
import { cascata, Entrada, Toque } from '../components/anim';
import { PlanoPrograma } from '../components/PlanoPrograma';
import { Visualizador } from '../components/Visualizador';
import { abrir as abrirItem, baixar, compartilhar, Visual } from '../data/arquivos';
import { DetalheTurma as DetTurma, ItemTopico, Tarefa, Turma } from '../data/types';
import { colors, fonts, themed } from '../theme';

const ROTULO_ITEM: Record<ItemTopico['tipo'], string> = { arquivo: 'ARQUIVO', video: 'VÍDEO', link: 'LINK', tarefa: 'TAREFA', outro: 'ITEM' };

type PropsLista = {
  turmas: Turma[]; semestre: string; ehAtual: boolean; semestreAtual: string;
  abrir: (id: string) => void; trocarSemestre: () => void; voltarAoAtual: () => void;
};

export function ListaTurmas({ turmas, semestre, ehAtual, semestreAtual, abrir, trocarSemestre, voltarAoAtual }: PropsLista) {
  return (
    <View style={{ gap: 16 }}>
      <Pressable onPress={trocarSemestre} accessibilityRole="button" accessibilityLabel={`Turmas ${semestre}. Toque para escolher outro semestre`} style={s.cab}>
        <Title>Turmas {semestre}</Title>
        <Text style={s.seta}>▾</Text>
      </Pressable>
      {!ehAtual && (
        <View style={s.faixa}>
          <Text style={s.faixaT}>Semestre anterior: só consulta (materiais, notas e frequência daquela época).</Text>
          <Chip label={`Voltar para ${semestreAtual}`} onPress={voltarAoAtual} />
        </View>
      )}
      {!turmas.length && <Card><Text style={s.meta}>Nenhuma turma neste semestre.</Text></Card>}
      {turmas.map((t, i) => (
        <Entrada key={t.id} atraso={cascata(i)}>
          <Toque onPress={() => abrir(t.id)} accessibilityRole="button" style={s.item}>
            <View style={[s.bar, { backgroundColor: t.cor }]} />
            <View style={{ flex: 1, gap: 4, paddingVertical: 16 }}>
              <Text style={s.name}>{t.nome}</Text>
              <Text style={s.meta}>{[t.dias, t.local].filter(Boolean).join(' · ')}</Text>
            </View>
          </Toque>
        </Entrada>
      ))}
    </View>
  );
}

type PropsDetalhe = { turmas: Turma[]; tarefas: Tarefa[]; id: string; detalhes: DetTurma[] | null; erroDetalhes?: string | null; voltar: () => void };

export function DetalheTurma({ turmas, tarefas: todasTarefas, id, detalhes, erroDetalhes, voltar }: PropsDetalhe) {
  // hooks sempre antes de qualquer return (regra do React)
  const [visual, setVisual] = useState<Visual | null>(null);
  const [baixando, setBaixando] = useState<string | null>(null);
  const t = turmas.find((x) => x.id === id);
  if (!t) return null;
  const tarefas = todasTarefas.filter((x) => x.turmaId === id);
  const det = detalhes?.find((x) => x.turmaId === id);
  const tocar = async (it: ItemTopico, modo: 'abrir' | 'salvar') => {
    if (baixando) return;
    setBaixando(it.titulo);
    try {
      if (modo === 'salvar' && it.arquivo) { const b = await baixar(it, t.id); await compartilhar(b.uri, it.titulo, b.mime); }
      else setVisual(await abrirItem(it, t.id));
    } catch (e) { Alert.alert('Não foi possível abrir', (e as Error).message); }
    finally { setBaixando(null); }
  };
  const faltas = (det?.frequencia?.dias ?? []).reduce((a, x) => a + x.faltas, 0);
  return (
    <View style={{ gap: 16 }}>
      <Chip label="← Turmas" onPress={voltar} />
      <View style={[s.hero, { backgroundColor: t.cor }]}>
        <Text style={s.kicker}>{t.codigo}</Text>
        <Text style={s.heroTitle}>{t.nome}</Text>
        {!!det?.professores?.length && <Text style={s.prof}>{det.professores.join(' · ')}</Text>}
      </View>
      <Card>
        {!!t.local && <Row label="Local" value={t.local} />}
        <Row label="Dias" value={t.dias} />
        <Row label="Período" value={t.periodo || '—'} />
        {!!t.notas?.resultado && <Row label="Resultado" value={`${t.notas.resultado}${t.notas.situacao ? ` · ${t.notas.situacao}` : ''}`} />}
        <Row label="Unidade 1" value={t.notas?.u1 || '—'} />
        <Row label="Unidade 2" value={t.notas?.u2 || '—'} />
        <Row label="AV1 / AV2 / AV3" value={det?.avaliacoes ? [det.avaliacoes.av1, det.avaliacoes.av2, det.avaliacoes.av3].map((n) => n || '—').join(' / ') : '—'} />
        <Row label="Faltas" value={det?.frequencia ? String(faltas) : t.notas?.faltas || '0'} />
        <Row label="Frequência" value={det?.frequencia ? `${det.frequencia.pctCH}%` : '—'} />
        <Row label="Aulas ministradas" value={det?.andamento ? `${det.andamento.ministradas} de ${det.andamento.total}` : '—'} />
      </Card>
      {t.aviso && (
        <View style={s.aviso}><Text style={s.avisoText}><Text style={{ fontFamily: fonts.bold }}>{t.aviso.data} · </Text>{t.aviso.texto}</Text></View>
      )}
      <PlanoPrograma turmaId={t.id} />
      <Text style={s.sec}>Postagens do professor</Text>
      {!detalhes && !erroDetalhes && <Text style={s.meta}>Carregando postagens…</Text>}
      {!detalhes && !!erroDetalhes && <Card><Text style={s.meta}>{erroDetalhes}</Text></Card>}
      {detalhes && !(det?.topicos?.length) && <Card><Text style={s.meta}>Nenhuma postagem encontrada nesta turma.</Text></Card>}
      {(det?.novidades?.length ?? 0) > 0 && (
        <Card>
          <Text style={s.meta}>Novidades</Text>
          {det!.novidades!.slice(0, 4).map((n, i) => (
            <Text key={i} style={s.nov}><Text style={{ fontFamily: fonts.bold }}>{n.data} · </Text>{n.texto}</Text>
          ))}
        </Card>
      )}
      {[...(det?.topicos ?? [])].reverse().map((tp, i) => (
        <Entrada key={i} atraso={cascata(i)}>
        <Card>
          <Text style={s.meta}>{tp.inicio === tp.fim ? tp.inicio : `${tp.inicio} – ${tp.fim}`}</Text>
          <Text style={s.name}>{tp.titulo}</Text>
          {!!tp.descricao && <Text style={s.desc} selectable>{tp.descricao}</Text>}
          {tp.itens.map((it, j) => (
            <View key={j} style={s.item2}>
              <Text style={s.tag}>{ROTULO_ITEM[it.tipo] ?? 'ITEM'}</Text>
              <View style={s.itemCorpo}>
                <Text style={s.itemText}>{it.titulo}</Text>
                {!!it.descricao && <Text style={s.meta}>{it.tipo === 'tarefa' ? `Prazo: ${it.descricao}` : it.descricao}</Text>}
              </View>
              {(it.url || it.arquivo) && (
                <View style={s.acoes}>
                  <Toque onPress={() => tocar(it, 'abrir')} disabled={!!baixando} accessibilityRole="button" accessibilityLabel={`Abrir ${it.titulo}`} style={[s.btn, s.btnPrim]} escala={0.93}>
                    {baixando === it.titulo ? <ActivityIndicator size="small" color="#fff" /> : <Text style={s.btnPrimT}>Abrir</Text>}
                  </Toque>
                  {!!it.arquivo && (
                    <Toque onPress={() => tocar(it, 'salvar')} disabled={!!baixando} accessibilityRole="button" accessibilityLabel={`Baixar ${it.titulo}`} style={s.btn} escala={0.93}>
                      <Text style={s.btnT}>Baixar</Text>
                    </Toque>
                  )}
                </View>
              )}
            </View>
          ))}
        </Card>
        </Entrada>
      ))}
      {tarefas.map((x) => (
        <Card key={x.id}>
          <Text style={s.meta}>{x.tipo} · {x.prazo}</Text>
          <Text style={s.name}>{x.nome}</Text>
        </Card>
      ))}
      <Visualizador item={visual} onFechar={() => setVisual(null)} onSalvar={() => visual && compartilhar(visual.uri, visual.titulo, visual.mime).catch((e) => Alert.alert('Não foi possível salvar', (e as Error).message))} />
    </View>
  );
}

const s = themed(() => ({
  cab: { flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'flex-start', minHeight: 44 },
  seta: { fontFamily: fonts.bold, fontSize: 20, color: colors.accent },
  faixa: { backgroundColor: colors.warnBg, borderRadius: 20, padding: 16, gap: 10 },
  faixaT: { fontFamily: fonts.body, fontSize: 14, color: colors.ink },
  item: { flexDirection: 'row', gap: 14, backgroundColor: colors.card, borderRadius: 20, paddingHorizontal: 16, alignItems: 'stretch' },
  bar: { width: 6, borderRadius: 3, marginVertical: 16 },
  name: { fontFamily: fonts.bold, fontSize: 15, color: colors.ink },
  meta: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  hero: { borderRadius: 24, padding: 22, gap: 8 },
  kicker: { fontFamily: fonts.semi, fontSize: 12, letterSpacing: 1, color: '#fff', opacity: 0.9 },
  heroTitle: { fontFamily: fonts.display, fontSize: 24, color: '#fff', lineHeight: 28 },
  prof: { fontFamily: fonts.semi, fontSize: 14, color: '#fff', opacity: 0.92 },
  sec: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink, marginTop: 4 },
  nov: { fontFamily: fonts.body, fontSize: 14, color: colors.ink },
  desc: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.ink, marginTop: 2 },
  item2: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, flexWrap: 'wrap' },
  acoes: { flexDirection: 'row', gap: 8 },
  btn: { minHeight: 40, minWidth: 64, paddingHorizontal: 12, borderRadius: 20, backgroundColor: colors.chip, alignItems: 'center', justifyContent: 'center' },
  btnPrim: { backgroundColor: colors.accent },
  btnT: { fontFamily: fonts.bold, fontSize: 13, color: colors.ink },
  btnPrimT: { fontFamily: fonts.bold, fontSize: 13, color: '#fff' },
  tag: { fontFamily: fonts.bold, fontSize: 10, letterSpacing: 0.5, color: colors.muted, backgroundColor: colors.chip, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 3, overflow: 'hidden' },
  itemCorpo: { flex: 1, minWidth: 140, gap: 2 },
  itemText: { fontFamily: fonts.semi, fontSize: 14, color: colors.ink },
  aviso: { backgroundColor: colors.warnBg, borderRadius: 20, padding: 16 },
  avisoText: { fontFamily: fonts.body, fontSize: 14, color: colors.ink },
}));
