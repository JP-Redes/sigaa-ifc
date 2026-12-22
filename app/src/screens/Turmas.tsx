import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { BarraPresenca, Chip, Grupo, Iniciais, Linha, Numero, Par, PontoPrazo, Prazo, Rotulo, Secao, Titulo, Vazio, Voltar } from '../components/ui';
import { cascata, Entrada } from '../components/anim';
import { IconeAbrir, IconeArquivo, IconeBaixar, IconeCaretDir, IconeLink, IconePdf, IconeTarefa, IconeVideo } from '../components/Icons';
import { PlanoPrograma } from '../components/PlanoPrograma';
import { Visualizador } from '../components/Visualizador';
import { abrir as abrirItem, baixar, compartilhar, Visual } from '../data/arquivos';
import { DetalheTurma as DetTurma, ItemTopico, Tarefa, Turma } from '../data/types';
import { colors, fonts, RAIO, tabular, themed } from '../theme';
import { faltasTxt, frase, limiteFaltas, pctPresenca, totalFaltas } from './Boletim';

const TIPO_ITEM: Record<ItemTopico['tipo'], string> = { arquivo: 'Arquivo', video: 'Vídeo', link: 'Link externo', tarefa: 'Tarefa', outro: 'Material' };

type PropsLista = {
  turmas: Turma[]; detalhes: DetTurma[] | null; semestre: string; ehAtual: boolean; semestreAtual: string; campus: string;
  abrir: (id: string) => void; trocarSemestre: () => void; voltarAoAtual: () => void;
};

/** "03/08 – 14/11" -> "14/11" (o fim do período da turma). */
export const fimPeriodo = (t: Turma) => t.periodo.split('–')[1]?.trim() ?? '';
const encerrouTxt = (t: Turma) => (fimPeriodo(t) ? `Encerrada em ${fimPeriodo(t)}` : 'Encerrada');

export function ListaTurmas({ turmas, detalhes, semestre, ehAtual, semestreAtual, campus, abrir, trocarSemestre, voltarAoAtual }: PropsLista) {
  const andamento = turmas.filter((t) => !t.encerrada);
  const encerradas = turmas.filter((t) => t.encerrada);
  const resumo = encerradas.length
    ? `${andamento.length} em andamento · ${encerradas.length} ${encerradas.length === 1 ? 'encerrada' : 'encerradas'}`
    : `${turmas.length} ${turmas.length === 1 ? 'turma' : 'turmas'} neste semestre`;
  const linha = (t: Turma, i: number) => {
    const d = detalhes?.find((x) => x.turmaId === t.id);
    const pct = pctPresenca(d);
    const sub = t.encerrada ? [encerrouTxt(t), t.notas?.situacao && frase(t.notas.situacao)] : [t.dias, t.local];
    return (
      <Entrada key={t.id} atraso={cascata(i)}>
        <Linha onPress={() => abrir(t.id)} rotuloA11y={`${t.nome}${t.encerrada ? `, ${encerrouTxt(t).toLowerCase()}` : ''}${d?.frequencia ? `, ${d.frequencia.pctCH}% de presença` : ''}`} style={{ paddingVertical: 16 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Rotulo numberOfLines={1}>{t.codigo}</Rotulo>
            <Text style={[s.nome, t.encerrada && { color: colors.muted }]}>{t.nome}</Text>
            <Rotulo>{sub.filter(Boolean).join(' · ')}</Rotulo>
            {!!d?.frequencia && <BarraPresenca pct={pct} style={{ marginTop: 12 }} />}
          </View>
          {!!d?.frequencia && (
            <View style={{ alignItems: 'flex-end', minWidth: 60 }}>
              <Text style={[s.pct, pct > 0 && pct < 75 && { color: colors.danger }]}>{d.frequencia.pctCH}%</Text>
              <Rotulo>presença</Rotulo>
            </View>
          )}
          <IconeCaretDir color={colors.muted} size={18} />
        </Linha>
      </Entrada>
    );
  };
  return (
    <View style={{ gap: 20 }}>
      <View style={{ gap: 4 }}>
        <View style={s.cab}>
          <Titulo>Turmas</Titulo>
          <Chip label={semestre} seta onPress={trocarSemestre} rotuloA11y={`Semestre ${semestre}. Toque para escolher outro semestre`} />
        </View>
        <Rotulo>{resumo}{campus ? ` · ${campus}` : ''}</Rotulo>
      </View>
      {!ehAtual && (
        <Grupo>
          <View style={s.faixa}>
            <Text style={s.faixaT}>Semestre anterior: só consulta de materiais, notas e frequência daquela época.</Text>
            <Chip label={`Voltar para ${semestreAtual}`} onPress={voltarAoAtual} />
          </View>
        </Grupo>
      )}
      {!turmas.length && <Vazio texto="Nenhuma turma neste semestre." />}
      {andamento.length > 0 && <Grupo>{andamento.map(linha)}</Grupo>}
      {encerradas.length > 0 && (
        <Secao titulo="Encerradas">
          <Grupo>{encerradas.map((t, i) => linha(t, andamento.length + i))}</Grupo>
        </Secao>
      )}
      {detalhes && turmas.length > 0 && <Rotulo style={{ paddingHorizontal: 4 }}>A barra mostra a presença. O traço marca o mínimo de 75%.</Rotulo>}
    </View>
  );
}

export type SecaoTurma = 'aulas' | 'notas' | 'plano';
type PropsDetalhe = {
  turmas: Turma[]; tarefas: Tarefa[]; id: string; detalhes: DetTurma[] | null; erroDetalhes?: string | null;
  secaoInicial?: SecaoTurma; voltar: () => void;
};

export function DetalheTurma({ turmas, tarefas: todasTarefas, id, detalhes, erroDetalhes, secaoInicial = 'aulas', voltar }: PropsDetalhe) {
  // hooks sempre antes de qualquer return (regra do React)
  const [secao, setSecao] = useState<SecaoTurma>(secaoInicial);
  const [visual, setVisual] = useState<Visual | null>(null);
  const [baixando, setBaixando] = useState<string | null>(null);
  const t = turmas.find((x) => x.id === id);
  // ao atualizar, uma turma que encerrou troca de id: sem isto a tela ficaria em branco
  if (!t) return <View style={{ gap: 12 }}><Voltar label="Turmas" onPress={voltar} /><Vazio texto="Esta turma mudou de lugar no SIGAA. Volte e abra de novo pela lista." /></View>;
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

  return (
    <View style={{ gap: 24 }}>
      <View style={{ gap: 6 }}>
        <Voltar label="Turmas" onPress={voltar} />
        <Rotulo>{t.codigo}</Rotulo>
        <Text style={s.titulo}>{t.nome}</Text>
        <Text style={s.meta}>{[t.dias, t.local].filter(Boolean).join(' · ')}</Text>
        {t.encerrada && (
          <View style={s.encerrada} accessibilityRole="text">
            <Text style={s.encerradaT}>{encerrouTxt(t)}</Text>
            <Text style={s.encerradaD}>Esta matéria terminou antes das outras e saiu da lista do SIGAA. Materiais, notas e frequência continuam aqui para consulta.</Text>
          </View>
        )}
        {(det?.professores ?? []).map((p) => (
          <View key={p} style={s.prof}>
            <Iniciais nome={p} tamanho={40} />
            <View style={{ flex: 1 }}>
              <Text style={s.nome}>{nomeProprio(p)}</Text>
              <Rotulo>Professor responsável</Rotulo>
            </View>
          </View>
        ))}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ marginHorizontal: -20 }}>
        <View style={{ width: 12 }} />
        {([['aulas', 'Aulas'], ['notas', 'Notas e frequência'], ['plano', 'Plano de ensino']] as [SecaoTurma, string][]).map(([k, l]) => (
          <Chip key={k} label={l} ativo={secao === k} onPress={() => setSecao(k)} />
        ))}
        <View style={{ width: 12 }} />
      </ScrollView>

      {secao === 'aulas' && (
        <>
          {t.aviso && (
            <Secao titulo="Aviso">
              <Grupo><View style={s.bloco}><Rotulo>{t.aviso.data}</Rotulo><Text style={s.texto}>{t.aviso.texto}</Text></View></Grupo>
            </Secao>
          )}
          {tarefas.length > 0 && (
            <Secao titulo="Atividades">
              <Grupo>
                {tarefas.map((x) => (
                  <Linha key={x.id}>
                    <PontoPrazo />
                    <View style={{ flex: 1, gap: 2 }}><Text style={s.nome}>{x.nome}</Text><Rotulo>{x.tipo}</Rotulo></View>
                    <Prazo>{x.prazo}</Prazo>
                  </Linha>
                ))}
              </Grupo>
            </Secao>
          )}
          <Secao titulo="Aulas">
            {!detalhes && !erroDetalhes && <View style={s.carregando}><ActivityIndicator color={colors.primaryInk} /><Rotulo>Buscando as postagens…</Rotulo></View>}
            {!detalhes && !!erroDetalhes && <Vazio texto={erroDetalhes} />}
            {detalhes && !(det?.topicos?.length) && <Vazio texto={det?.topicos ? 'O professor ainda não publicou aulas nesta turma.' : 'Não deu para abrir esta turma no SIGAA agora. Puxe para atualizar.'} />}
            {(det?.novidades?.length ?? 0) > 0 && (
              <Grupo>
                {det!.novidades!.slice(0, 4).map((n, i) => (
                  <Linha key={i}><Text style={s.data}>{n.data}</Text><Text style={[s.texto, { flex: 1 }]}>{n.texto}</Text></Linha>
                ))}
              </Grupo>
            )}
            {[...(det?.topicos ?? [])].reverse().map((tp, i) => (
              <Entrada key={`${tp.inicio}${tp.titulo}`} atraso={cascata(i)}>
                <Grupo>
                  <View style={s.bloco}>
                    <View style={s.topicoCab}>
                      <Text style={[s.nome, { flex: 1 }]}>{tp.titulo}</Text>
                      <Text style={s.data}>{tp.inicio === tp.fim ? tp.inicio : `${tp.inicio}–${tp.fim}`}</Text>
                    </View>
                    {!!tp.descricao && <Text style={s.texto} selectable>{tp.descricao}</Text>}
                  </View>
                  {tp.itens.map((it, j) => (
                    <Material key={j} item={it} baixando={baixando === it.titulo} ocupado={!!baixando} tocar={tocar} />
                  ))}
                </Grupo>
              </Entrada>
            ))}
          </Secao>
        </>
      )}

      {secao === 'notas' && <NotasFrequencia turma={t} det={det} carregando={!detalhes && !erroDetalhes} erro={erroDetalhes} />}
      {secao === 'plano' && <PlanoPrograma turmaId={t.id} />}

      <Visualizador item={visual} onFechar={() => setVisual(null)} onSalvar={() => visual && compartilhar(visual.uri, visual.titulo, visual.mime).catch((e) => Alert.alert('Não foi possível salvar', (e as Error).message))} />
    </View>
  );
}

/** "PROFESSOR EXEMPLO DA SILVA" -> "Professor Exemplo da Silva" */
const nomeProprio = (n: string) => n.toLowerCase().split(' ').map((p) => (/^(da|de|do|das|dos|e)$/.test(p) ? p : p.charAt(0).toUpperCase() + p.slice(1))).join(' ');

function Material({ item: it, baixando, ocupado, tocar }: { item: ItemTopico; baixando: boolean; ocupado: boolean; tocar: (it: ItemTopico, m: 'abrir' | 'salvar') => void }) {
  const pdf = /\.pdf$/i.test(it.titulo);
  const Icone = it.tipo === 'arquivo' ? (pdf ? IconePdf : IconeArquivo) : it.tipo === 'video' ? IconeVideo : it.tipo === 'link' ? IconeLink : it.tipo === 'tarefa' ? IconeTarefa : IconeArquivo;
  const abre = !!(it.url || it.arquivo);
  return (
    <Linha onPress={abre ? () => tocar(it, 'abrir') : undefined} disabled={ocupado} rotuloA11y={`Abrir ${it.titulo}`}>
      <View style={s.slot}><Icone color={colors.muted} size={22} /></View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={s.itemT}>{it.titulo}</Text>
        {it.tipo === 'tarefa' && it.descricao
          ? <View style={s.entrega}><PontoPrazo /><Text style={s.prazoT}>entrega {it.descricao}</Text></View>
          : <Rotulo numberOfLines={2}>{it.descricao || (pdf ? 'PDF' : TIPO_ITEM[it.tipo])}</Rotulo>}
      </View>
      {baixando ? <ActivityIndicator color={colors.primaryInk} /> : it.arquivo ? (
        <Pressable onPress={() => tocar(it, 'salvar')} disabled={ocupado} accessibilityRole="button" accessibilityLabel={`Baixar ${it.titulo}`} hitSlop={8} style={s.acao}>
          <IconeBaixar color={colors.muted} size={22} />
        </Pressable>
      ) : abre ? <IconeAbrir color={colors.muted} size={20} /> : null}
    </Linha>
  );
}

function NotasFrequencia({ turma: t, det, carregando, erro }: { turma: Turma; det?: DetTurma; carregando: boolean; erro?: string | null }) {
  if (carregando) return <View style={s.carregando}><ActivityIndicator color={colors.primaryInk} /><Rotulo>Buscando notas e frequência…</Rotulo></View>;
  const a = det?.avaliacoes, f = det?.frequencia;
  const pct = pctPresenca(det), faltas = totalFaltas(det), lim = limiteFaltas(det);
  const diasFalta = (f?.dias ?? []).filter((x) => x.faltas > 0);
  return (
    <>
      <Secao titulo="Notas">
        <Grupo>
          <Par rotulo="AV1" valor={a?.av1} />
          <Par rotulo="AV2" valor={a?.av2} />
          <Par rotulo="AV3" valor={a?.av3} />
          <Par rotulo="Unid. 1" valor={t.notas?.u1} />
          <Par rotulo="Unid. 2" valor={t.notas?.u2} />
          {!!t.notas?.resultado && <Par rotulo="Resultado" valor={t.notas.resultado} />}
        </Grupo>
        {!!t.notas?.situacao && <Rotulo style={{ paddingHorizontal: 4 }}>Situação: {frase(t.notas.situacao)}</Rotulo>}
      </Secao>
      <Secao titulo="Frequência">
        {!f ? <Vazio texto={erro || 'O SIGAA ainda não tem frequência lançada nesta turma.'} /> : (
          <Grupo>
            <View style={s.bloco}>
              <Numero valor={`${f.pctCH}%`} cor={pct > 0 && pct < 75 ? colors.danger : undefined} />
              <BarraPresenca pct={pct} style={{ marginTop: 12 }} />
              <View style={s.freqRodape}>
                <Rotulo>75% mínimo</Rotulo>
                <Rotulo>{faltasTxt(faltas)}{lim ? ` · limite ${lim}` : ''}</Rotulo>
              </View>
            </View>
            {!!det?.andamento && <Par rotulo="Aulas ministradas" valor={`${det.andamento.ministradas} de ${det.andamento.total}`} />}
            <Par rotulo="Presenças registradas" valor={f.presencas} vazio="—" />
          </Grupo>
        )}
      </Secao>
      {diasFalta.length > 0 && (
        <Secao titulo="Dias com falta">
          <Grupo>
            {diasFalta.map((x) => (
              <Linha key={x.data} style={{ justifyContent: 'space-between' }}>
                <Text style={s.nome}>{x.data}</Text>
                <Text style={s.falta}>{faltasTxt(x.faltas)}</Text>
              </Linha>
            ))}
          </Grupo>
        </Secao>
      )}
    </>
  );
}

const s = themed(() => ({
  cab: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  faixa: { padding: 16, gap: 12 },
  encerrada: { marginTop: 10, padding: 14, gap: 4, borderRadius: RAIO, backgroundColor: colors.surface },
  encerradaT: { fontFamily: fonts.bold, fontSize: 14, color: colors.ink },
  encerradaD: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 19, color: colors.muted },
  faixaT: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: colors.ink },
  nome: { fontFamily: fonts.semi, fontSize: 15, color: colors.ink },
  pct: { fontFamily: fonts.display, fontSize: 22, color: colors.ink, ...tabular },
  titulo: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 34, letterSpacing: -0.3, color: colors.ink },
  meta: { fontFamily: fonts.medium, fontSize: 15, color: colors.ink },
  prof: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10 },
  bloco: { padding: 16, gap: 6 },
  topicoCab: { flexDirection: 'row', alignItems: 'baseline', gap: 12 },
  data: { fontFamily: fonts.medium, fontSize: 13, color: colors.muted, ...tabular },
  texto: { fontFamily: fonts.body, fontSize: 15, lineHeight: 23, color: colors.ink },
  slot: { width: 24, alignItems: 'center' },
  itemT: { fontFamily: fonts.medium, fontSize: 15, color: colors.ink },
  entrega: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  prazoT: { fontFamily: fonts.medium, fontSize: 13, color: colors.ink, textDecorationLine: 'underline', textDecorationColor: colors.amber },
  acao: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', marginRight: -10 },
  carregando: { alignItems: 'center', gap: 12, paddingVertical: 32 },
  freqRodape: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  falta: { fontFamily: fonts.semi, fontSize: 14, color: colors.danger },
}));
