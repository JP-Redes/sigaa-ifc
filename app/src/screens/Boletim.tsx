import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { BarraPresenca, Grupo, Linha, Numero, Rotulo, Secao, Segmentado, Titulo, Vazio } from '../components/ui';
import { cascata, Entrada } from '../components/anim';
import { IconeCaretDir } from '../components/Icons';
import { Dados, DetalheTurma } from '../data/types';
import { colors, fonts, tabular, themed } from '../theme';
import { media } from './Home';

const num = (s?: string) => Number((s ?? '').replace(',', '.')) || 0;
export const totalFaltas = (d?: DetalheTurma) => (d?.frequencia?.dias ?? []).reduce((a, x) => a + x.faltas, 0);
/** Regra exibida pelo SIGAA: mínimo de 75% da carga horária. */
export const limiteFaltas = (d?: DetalheTurma) => Math.floor(num(d?.frequencia?.aulasCH) * 0.25);
export const pctPresenca = (d?: DetalheTurma) => num(d?.frequencia?.pctCH);
/** "APROVADO POR NOTA" -> "Aprovado por nota" */
export const frase = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : '—');
export const faltasTxt = (n: number) => `${n} ${n === 1 ? 'falta' : 'faltas'}`;
/** Turmas do semestre atual: as em andamento e, depois, as que já encerraram. */
const doSemestre = (d: Dados) => [...d.turmas, ...(d.encerradas ?? [])];

type Aba = 'notas' | 'frequencia';
type Props = { dados: Dados; detalhes: DetalheTurma[] | null; erro: string | null; abrirTurma: (id: string, secao?: 'notas') => void };

export default function Boletim({ dados, detalhes, erro, abrirTurma }: Props) {
  const [aba, setAba] = useState<Aba>('notas');
  return (
    <View style={{ gap: 24 }}>
      <Titulo>Boletim</Titulo>
      <Segmentado<Aba> opcoes={[{ id: 'notas', label: 'Notas' }, { id: 'frequencia', label: 'Frequência' }]} valor={aba} onChange={setAba} />
      {aba === 'notas' ? <Notas dados={dados} detalhes={detalhes} erro={erro} /> : <Presenca dados={dados} detalhes={detalhes} erro={erro} abrirTurma={abrirTurma} />}
    </View>
  );
}

const v = (s?: string) => (s && s.length ? s : '—');

function Notas({ dados, detalhes, erro }: Pick<Props, 'dados' | 'detalhes' | 'erro'>) {
  const anteriores = dados.historico.filter((p) => p.semestre !== dados.aluno.semestre);
  return (
    <View style={{ gap: 32 }}>
      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', gap: 32 }}>
          <Numero rotulo="MC" valor={media(dados.aluno.mc)} />
          <Numero rotulo="IRA" valor={media(dados.aluno.ira)} />
        </View>
        <Rotulo>Média de conclusão e índice de rendimento acadêmico.</Rotulo>
      </View>

      <Secao titulo={dados.aluno.semestre}>
        {!doSemestre(dados).length && <Vazio texto="Nenhuma turma neste semestre." />}
        {doSemestre(dados).map((t, i) => {
          const d = detalhes?.find((x) => x.turmaId === t.id);
          const a = d?.avaliacoes;
          const faltas = d?.frequencia ? totalFaltas(d) : num(t.notas?.faltas);
          return (
            <Entrada key={t.id} atraso={cascata(i)}>
              <Grupo>
                <View style={s.cartao}>
                  <View style={s.topo}>
                    <Rotulo style={{ flex: 1 }} numberOfLines={1}>{t.codigo}</Rotulo>
                    <Rotulo>{t.encerrada ? `Encerrada · ${faltasTxt(faltas)}` : faltasTxt(faltas)}</Rotulo>
                  </View>
                  <Text style={s.nome}>{t.nome}</Text>
                  <View style={s.grade}>
                    <Cel l="AV1" v={v(a?.av1)} /><Cel l="AV2" v={v(a?.av2)} /><Cel l="AV3" v={v(a?.av3)} />
                    <Cel l="Unid. 1" v={v(t.notas?.u1)} /><Cel l="Unid. 2" v={v(t.notas?.u2)} />
                  </View>
                  {!detalhes && <Rotulo>{erro ? 'AV1–AV3 indisponíveis agora. Puxe para atualizar.' : 'Buscando AV1–AV3…'}</Rotulo>}
                  {!!t.notas?.situacao && <Text style={[s.sit, /REPROV/i.test(t.notas.situacao) && { color: colors.danger }]}>{frase(t.notas.situacao)}{t.notas.resultado ? ` · ${t.notas.resultado}` : ''}</Text>}
                </View>
              </Grupo>
            </Entrada>
          );
        })}
      </Secao>

      {anteriores.length > 0 && (
        <Secao titulo="Semestres anteriores">
          {anteriores.map((p) => (
            <Grupo key={p.semestre}>
              <Linha><Text style={s.sem}>{p.semestre}</Text></Linha>
              {p.disciplinas.map((d) => (
                <Linha key={d.codigo}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.nomeLista}>{d.nome}</Text>
                    <Rotulo>{d.codigo}{d.faltas ? ` · ${faltasTxt(num(d.faltas))}` : ''}</Rotulo>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 2 }}>
                    <Text style={s.resultado}>{v(d.resultado)}</Text>
                    <Text style={[s.sitLista, /REPROV/i.test(d.situacao) && { color: colors.danger }]}>{frase(d.situacao)}</Text>
                  </View>
                </Linha>
              ))}
            </Grupo>
          ))}
        </Secao>
      )}
    </View>
  );
}

function Presenca({ dados, detalhes, erro, abrirTurma }: Omit<Props, 'dados'> & { dados: Dados }) {
  if (erro && !detalhes) return <Vazio texto={erro} />;
  if (!detalhes) return <View style={s.carregando}><ActivityIndicator color={colors.primaryInk} /><Rotulo>Lendo as turmas no SIGAA…</Rotulo></View>;
  return (
    <View style={{ gap: 12 }}>
      <Grupo>
        {doSemestre(dados).map((t) => {
          const d = detalhes.find((x) => x.turmaId === t.id);
          const pct = pctPresenca(d);
          const risco = pct > 0 && pct < 75;
          const lim = limiteFaltas(d);
          return (
            <Linha key={t.id} onPress={() => abrirTurma(t.id, 'notas')} rotuloA11y={`${t.nome}, ${d?.frequencia ? `${d.frequencia.pctCH}% de presença` : 'sem frequência'}`}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={s.nomeLista}>{t.nome}</Text>
                <Rotulo>{t.encerrada ? 'Encerrada · ' : ''}{faltasTxt(totalFaltas(d))}{lim && !t.encerrada ? ` · limite ${lim}` : ''}</Rotulo>
                <BarraPresenca pct={pct} style={{ marginTop: 8 }} />
              </View>
              <View style={{ alignItems: 'flex-end', minWidth: 60 }}>
                <Text style={[s.pct, risco && { color: colors.danger }]}>{d?.frequencia ? `${d.frequencia.pctCH}%` : '—'}</Text>
                <Rotulo>presença</Rotulo>
              </View>
              <IconeCaretDir color={colors.muted} size={18} />
            </Linha>
          );
        })}
      </Grupo>
      <Rotulo style={{ paddingHorizontal: 4 }}>O traço marca o mínimo de 75% de presença. O limite de faltas é uma estimativa sobre a carga horária.</Rotulo>
    </View>
  );
}

const Cel = ({ l, v: val }: { l: string; v: string }) => (
  <View style={s.cel}><Rotulo>{l}</Rotulo><Text style={s.celV}>{val}</Text></View>
);

const s = themed(() => ({
  cartao: { padding: 16, gap: 4 },
  topo: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  nome: { fontFamily: fonts.semi, fontSize: 16, color: colors.ink },
  grade: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 10, marginTop: 12 },
  cel: { width: '20%', minWidth: 58, gap: 2 },
  celV: { fontFamily: fonts.display, fontSize: 19, color: colors.ink, ...tabular },
  sit: { fontFamily: fonts.medium, fontSize: 13, color: colors.primaryInk, marginTop: 8 },
  sem: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink, ...tabular },
  nomeLista: { fontFamily: fonts.semi, fontSize: 15, color: colors.ink },
  resultado: { fontFamily: fonts.display, fontSize: 17, color: colors.ink, ...tabular },
  sitLista: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted },
  pct: { fontFamily: fonts.display, fontSize: 22, color: colors.ink, ...tabular },
  carregando: { alignItems: 'center', gap: 12, paddingTop: 48 },
}));
