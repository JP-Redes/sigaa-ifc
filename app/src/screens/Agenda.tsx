import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import { Botao, Chip, Grupo, Linha, PontoPrazo, Prazo, Rotulo, Secao, Titulo, Vazio } from '../components/ui';
import { cascata, Entrada, Toque } from '../components/anim';
import { IconeCaretDir, IconeCaretEsq, IconeCheck, IconeLixo } from '../components/Icons';
import { carregarAgenda, salvarAgenda } from '../data/agenda';
import {
  DIAS_SEMANA, Marcacao, MAX_MARCACOES, TIPOS, TipoMarcacao, deIso, dm, inicioSemana, iso, normalizarHora, novoId, ordenar,
  prazoNoDia, somarDias, temAulaNoDia, turnoNoDia,
} from '../data/agendaLogica';
import { Dados } from '../data/types';
import { colors, fonts, RAIO, tabular, themed } from '../theme';

const ROTULO_TIPO: Record<TipoMarcacao, string> = { lembrete: 'Lembrete', prova: 'Prova', trabalho: 'Trabalho', outro: 'Outro' };
const NOMES = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

export default function Agenda({ dados }: { dados: Dados }) {
  const hoje = new Date();
  const [semana, setSemana] = useState(() => inicioSemana(hoje));
  const [dia, setDia] = useState(() => iso(hoje));
  const [itens, setItens] = useState<Marcacao[]>([]);
  const [pronto, setPronto] = useState(false);
  const [novo, setNovo] = useState(false);
  const [titulo, setTitulo] = useState('');
  const [hora, setHora] = useState('');
  const [tipo, setTipo] = useState<TipoMarcacao>('lembrete');
  const [turmaId, setTurmaId] = useState<string | undefined>();
  const salvando = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => { carregarAgenda().then((l) => { setItens(l); setPronto(true); }); }, []);
  const gravar = (lista: Marcacao[]) => {
    setItens(lista);
    salvando.current = salvando.current.then(() => salvarAgenda(lista)).catch(() => Alert.alert('Agenda', 'Não foi possível salvar no aparelho.'));
  };

  const dias = useMemo(() => Array.from({ length: 7 }, (_, i) => somarDias(semana, i)), [semana]);
  const dataSel = deIso(dia);
  const aulas = useMemo(() => dados.turmas.filter((t) => temAulaNoDia(t, dataSel)), [dados, dia]);
  const prazos = useMemo(() => dados.tarefas.filter((t) => prazoNoDia(t.prazo, dataSel)), [dados, dia]);
  const doDia = useMemo(() => ordenar(itens.filter((m) => m.data === dia)), [itens, dia]);
  const temAlgo = (d: Date) => itens.some((m) => m.data === iso(d)) || dados.tarefas.some((t) => prazoNoDia(t.prazo, d));
  const nomeTurma = (id?: string) => dados.turmas.find((t) => t.id === id)?.nome;
  const ehHoje = dia === iso(hoje);

  const irPara = (d: Date) => { setSemana(inicioSemana(d)); setDia(iso(d)); };
  const salvar = () => {
    const t = titulo.trim();
    if (!t) return Alert.alert('Agenda', 'Escreva um título.');
    const h = hora.trim() ? normalizarHora(hora) : undefined;
    if (hora.trim() && !h) return Alert.alert('Agenda', 'Hora inválida. Use por exemplo 19:30.');
    if (itens.length >= MAX_MARCACOES) return Alert.alert('Agenda', 'Limite de marcações atingido. Apague algumas antigas.');
    gravar([...itens, { id: novoId(), titulo: t.slice(0, 120), data: dia, hora: h, tipo, turmaId, feito: false }]);
    setTitulo(''); setHora(''); setTipo('lembrete'); setTurmaId(undefined); setNovo(false);
  };
  const alternar = (id: string) => gravar(itens.map((m) => (m.id === id ? { ...m, feito: !m.feito } : m)));
  const apagar = (m: Marcacao) => Alert.alert('Apagar marcação?', m.titulo, [
    { text: 'Cancelar', style: 'cancel' }, { text: 'Apagar', style: 'destructive', onPress: () => gravar(itens.filter((x) => x.id !== m.id)) },
  ]);

  const vazioDia = pronto && !aulas.length && !prazos.length && !doDia.length;
  return (
    <View style={{ gap: 24 }}>
      <View style={s.cab}>
        <Titulo>Agenda</Titulo>
        {!ehHoje && <Chip label="Hoje" onPress={() => irPara(hoje)} />}
      </View>

      <View style={{ gap: 12 }}>
        <View style={s.nav}>
          <Pressable onPress={() => setSemana(somarDias(semana, -7))} accessibilityRole="button" accessibilityLabel="Semana anterior" style={s.seta} hitSlop={6}>
            <IconeCaretEsq color={colors.ink} size={20} />
          </Pressable>
          <Text style={s.mes}>{dm(dias[0])} – {dm(dias[6])}</Text>
          <Pressable onPress={() => setSemana(somarDias(semana, 7))} accessibilityRole="button" accessibilityLabel="Próxima semana" style={s.seta} hitSlop={6}>
            <IconeCaretDir color={colors.ink} size={20} />
          </Pressable>
        </View>
        <View style={s.semana}>
          {dias.map((d) => {
            const sel = iso(d) === dia, eHoje = iso(d) === iso(hoje);
            return (
              <Toque key={iso(d)} onPress={() => setDia(iso(d))} accessibilityRole="button" accessibilityState={{ selected: sel }}
                accessibilityLabel={`${NOMES[d.getDay()]} ${dm(d)}${eHoje ? ', hoje' : ''}`} style={[s.dia, sel && s.diaSel]} escala={0.92}>
                <Text style={[s.diaSem, eHoje && { color: colors.primaryInk }, sel && s.diaSelT]}>{DIAS_SEMANA[d.getDay()]}</Text>
                <Text style={[s.diaNum, eHoje && { color: colors.primaryInk }, sel && s.diaSelT]}>{d.getDate()}</Text>
                <View style={[s.ponto, { opacity: temAlgo(d) ? 1 : 0 }, sel && { backgroundColor: colors.onPrimary }]} />
              </Toque>
            );
          })}
        </View>
      </View>

      <Secao titulo={`${NOMES[dataSel.getDay()]}, ${dm(dataSel)}`} direita={ehHoje ? 'Hoje' : undefined}>
        {vazioDia && <Vazio texto="Nada marcado para este dia." />}
        {(aulas.length > 0 || prazos.length > 0) && (
          <Grupo>
            {aulas.map((t) => (
              <Linha key={t.id}>
                <View style={s.marcaAula} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={s.nome}>{t.nome}</Text>
                  <Rotulo>Aula · {[turnoNoDia(t.dias, dataSel.getDay()) || t.dias, t.local].filter(Boolean).join(' · ')}</Rotulo>
                </View>
              </Linha>
            ))}
            {prazos.map((t) => (
              <Linha key={t.id}>
                <PontoPrazo />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={s.nome}>{t.nome}</Text>
                  <Rotulo numberOfLines={1}>{t.tipo} · {t.turma}</Rotulo>
                </View>
                <Prazo>{t.prazo}</Prazo>
              </Linha>
            ))}
          </Grupo>
        )}
        {doDia.length > 0 && (
          <Grupo>
            {doDia.map((m, i) => (
              <Entrada key={m.id} atraso={cascata(i)}>
                <Linha style={m.feito ? { opacity: 0.55 } : undefined}>
                  <Pressable onPress={() => alternar(m.id)} accessibilityRole="checkbox" accessibilityState={{ checked: m.feito }}
                    accessibilityLabel={`${m.titulo}, ${m.feito ? 'feito' : 'pendente'}`} hitSlop={10} style={[s.caixa, m.feito && s.caixaOn]}>
                    {m.feito && <IconeCheck color={colors.onPrimary} size={16} />}
                  </Pressable>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Rotulo>{ROTULO_TIPO[m.tipo]}{m.hora ? ` · ${m.hora}` : ''}</Rotulo>
                    <Text style={[s.nome, m.feito && { textDecorationLine: 'line-through' }]}>{m.titulo}</Text>
                    {!!nomeTurma(m.turmaId) && <Rotulo numberOfLines={1}>{nomeTurma(m.turmaId)}</Rotulo>}
                  </View>
                  <Pressable onPress={() => apagar(m)} accessibilityRole="button" accessibilityLabel={`Apagar ${m.titulo}`} style={s.lixo}>
                    <IconeLixo color={colors.muted} size={20} />
                  </Pressable>
                </Linha>
              </Entrada>
            ))}
          </Grupo>
        )}
      </Secao>

      {novo ? (
        <Secao titulo="Nova marcação">
          <Grupo>
            <View style={s.form}>
              <TextInput value={titulo} onChangeText={setTitulo} placeholder="Título (ex.: Estudar para a prova)" placeholderTextColor={colors.muted} maxLength={120} style={s.input} accessibilityLabel="Título" autoFocus />
              <TextInput value={hora} onChangeText={setHora} placeholder="Hora (opcional, ex.: 19:30)" placeholderTextColor={colors.muted} keyboardType="numbers-and-punctuation" maxLength={5} style={s.input} accessibilityLabel="Hora" />
              <Rotulo>Tipo</Rotulo>
              <View style={s.chips}>
                {TIPOS.map((t) => <Chip key={t.id} label={t.label} ativo={tipo === t.id} onPress={() => setTipo(t.id)} />)}
              </View>
              <Rotulo>Turma (opcional)</Rotulo>
              <View style={s.chips}>
                {dados.turmas.map((t) => (
                  <Chip key={t.id} label={t.nome.length > 24 ? `${t.nome.slice(0, 23)}…` : t.nome} ativo={turmaId === t.id} onPress={() => setTurmaId(turmaId === t.id ? undefined : t.id)} />
                ))}
              </View>
            </View>
          </Grupo>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Botao label="Cancelar" secundario onPress={() => setNovo(false)} style={{ flex: 1 }} />
            <Botao label="Salvar" onPress={salvar} style={{ flex: 1 }} />
          </View>
        </Secao>
      ) : (
        <Botao label="Nova marcação" onPress={() => setNovo(true)} />
      )}
      <Rotulo style={{ textAlign: 'center' }}>As marcações ficam salvas só neste aparelho. Desinstalar o app apaga a agenda.</Rotulo>
    </View>
  );
}

const s = themed(() => ({
  cab: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  nav: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mes: { flex: 1, fontFamily: fonts.semi, fontSize: 15, color: colors.ink, textAlign: 'center', ...tabular },
  seta: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  semana: { flexDirection: 'row', gap: 4 },
  dia: { flex: 1, minHeight: 68, borderRadius: RAIO, alignItems: 'center', justifyContent: 'center', gap: 3 },
  diaSel: { backgroundColor: colors.primary },
  diaSem: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted },
  diaNum: { fontFamily: fonts.bold, fontSize: 18, color: colors.ink, ...tabular },
  diaSelT: { color: colors.onPrimary },
  ponto: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.amber },
  marcaAula: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.primary },
  nome: { fontFamily: fonts.semi, fontSize: 15, color: colors.ink },
  caixa: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, borderColor: colors.muted, alignItems: 'center', justifyContent: 'center' },
  caixaOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  lixo: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', marginRight: -10 },
  form: { padding: 16, gap: 10 },
  input: { minHeight: 48, borderRadius: 12, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, fontFamily: fonts.body, fontSize: 15, color: colors.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
}));
