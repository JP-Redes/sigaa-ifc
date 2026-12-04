import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import { Card, Chip, Title } from '../components/ui';
import { cascata, Entrada, Toque } from '../components/anim';
import { carregarAgenda, salvarAgenda } from '../data/agenda';
import {
  DIAS_SEMANA, Marcacao, MAX_MARCACOES, TIPOS, TipoMarcacao, deIso, dm, inicioSemana, iso, normalizarHora, novoId, ordenar,
  prazoNoDia, somarDias, temAulaNoDia, turnoNoDia,
} from '../data/agendaLogica';
import { Dados } from '../data/types';
import { colors, fonts, themed } from '../theme';

const ROTULO_TIPO: Record<TipoMarcacao, string> = { lembrete: 'LEMBRETE', prova: 'PROVA', trabalho: 'TRABALHO', outro: 'OUTRO' };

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

  return (
    <View style={{ gap: 14 }}>
      <Title>Agenda</Title>
      <View style={s.nav}>
        <Pressable onPress={() => setSemana(somarDias(semana, -7))} accessibilityRole="button" accessibilityLabel="Semana anterior" style={s.seta}><Text style={s.setaT}>‹</Text></Pressable>
        <Text style={s.mes}>{dm(dias[0])} – {dm(dias[6])}</Text>
        <Pressable onPress={() => setSemana(somarDias(semana, 7))} accessibilityRole="button" accessibilityLabel="Próxima semana" style={s.seta}><Text style={s.setaT}>›</Text></Pressable>
        <Chip label="Hoje" onPress={() => irPara(hoje)} />
      </View>
      <View style={s.semana}>
        {dias.map((d) => {
          const sel = iso(d) === dia;
          return (
            <Toque key={iso(d)} onPress={() => setDia(iso(d))} accessibilityRole="button" accessibilityLabel={`${DIAS_SEMANA[d.getDay()]} ${dm(d)}`} style={[s.dia, sel && s.diaSel]} escala={0.92}>
              <Text style={[s.diaSem, sel && s.diaSelT]}>{DIAS_SEMANA[d.getDay()]}</Text>
              <Text style={[s.diaNum, sel && s.diaSelT]}>{d.getDate()}</Text>
              <View style={[s.ponto, { opacity: temAlgo(d) ? 1 : 0 }, sel && { backgroundColor: '#fff' }]} />
            </Toque>
          );
        })}
      </View>

      <Text style={s.sec}>{DIAS_SEMANA[dataSel.getDay()]}, {dm(dataSel)}{ehHoje ? ' · hoje' : ''}</Text>

      {aulas.length > 0 && aulas.map((t) => (
        <View key={t.id} style={s.aula}>
          <View style={[s.barra, { backgroundColor: t.cor }]} />
          <View style={{ flex: 1, paddingVertical: 12 }}>
            <Text style={s.nome}>{t.nome}</Text>
            <Text style={s.meta}>Aula · {turnoNoDia(t.dias, dataSel.getDay()) || t.dias} · {t.local}</Text>
          </View>
        </View>
      ))}
      {prazos.map((t) => (
        <Card key={t.id}>
          <Text style={s.tag}>{t.tipo.toUpperCase()} · PRAZO</Text>
          <Text style={s.nome}>{t.nome}</Text>
          <Text style={s.meta}>{t.turma} · {t.prazo}</Text>
        </Card>
      ))}
      {doDia.map((m, i) => (
        <Entrada key={m.id} atraso={cascata(i)}>
        <Card style={m.feito ? { opacity: 0.55 } : undefined}>
          <View style={s.linha}>
            <Pressable onPress={() => alternar(m.id)} accessibilityRole="checkbox" accessibilityState={{ checked: m.feito }} accessibilityLabel={`${m.titulo}, ${m.feito ? 'feito' : 'pendente'}`} style={[s.caixa, m.feito && s.caixaOn]}>
              {m.feito && <Text style={s.check}>✓</Text>}
            </Pressable>
            <View style={{ flex: 1 }}>
              <Text style={s.tag}>{ROTULO_TIPO[m.tipo]}{m.hora ? ` · ${m.hora}` : ''}</Text>
              <Text style={[s.nome, m.feito && { textDecorationLine: 'line-through' }]}>{m.titulo}</Text>
              {!!nomeTurma(m.turmaId) && <Text style={s.meta}>{nomeTurma(m.turmaId)}</Text>}
            </View>
            <Pressable onPress={() => apagar(m)} accessibilityRole="button" accessibilityLabel={`Apagar ${m.titulo}`} style={s.lixo}><Text style={s.lixoT}>Apagar</Text></Pressable>
          </View>
        </Card>
        </Entrada>
      ))}
      {pronto && !aulas.length && !prazos.length && !doDia.length && <Card><Text style={s.meta}>Nada marcado para este dia.</Text></Card>}

      {novo ? (
        <Card style={{ gap: 10 }}>
          <Text style={s.nome}>Nova marcação · {DIAS_SEMANA[dataSel.getDay()]}, {dm(dataSel)}</Text>
          <TextInput value={titulo} onChangeText={setTitulo} placeholder="Título (ex.: Estudar para a prova)" placeholderTextColor={colors.muted} maxLength={120} style={s.input} accessibilityLabel="Título" />
          <TextInput value={hora} onChangeText={setHora} placeholder="Hora (opcional, ex.: 19:30)" placeholderTextColor={colors.muted} keyboardType="numbers-and-punctuation" maxLength={5} style={s.input} accessibilityLabel="Hora" />
          <View style={s.chips}>
            {TIPOS.map((t) => (
              <Pressable key={t.id} onPress={() => setTipo(t.id)} accessibilityRole="button" accessibilityState={{ selected: tipo === t.id }} style={[s.opt, tipo === t.id && s.optOn]}>
                <Text style={[s.optT, tipo === t.id && s.optOnT]}>{t.label}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={s.meta}>Turma (opcional)</Text>
          <View style={s.chips}>
            {dados.turmas.map((t) => (
              <Pressable key={t.id} onPress={() => setTurmaId(turmaId === t.id ? undefined : t.id)} accessibilityRole="button" accessibilityState={{ selected: turmaId === t.id }} style={[s.opt, turmaId === t.id && s.optOn]}>
                <Text style={[s.optT, turmaId === t.id && s.optOnT]} numberOfLines={1}>{t.nome.length > 22 ? `${t.nome.slice(0, 21)}…` : t.nome}</Text>
              </Pressable>
            ))}
          </View>
          <View style={s.acoes}>
            <Pressable onPress={salvar} accessibilityRole="button" style={[s.btn, s.btnPrim]}><Text style={s.btnPrimT}>Salvar</Text></Pressable>
            <Pressable onPress={() => setNovo(false)} accessibilityRole="button" style={s.btn}><Text style={s.btnT}>Cancelar</Text></Pressable>
          </View>
        </Card>
      ) : (
        <Pressable onPress={() => setNovo(true)} accessibilityRole="button" style={[s.btn, s.btnPrim, { alignSelf: 'stretch' }]}><Text style={s.btnPrimT}>+ Nova marcação</Text></Pressable>
      )}
      <Text style={s.nota}>As marcações ficam salvas só neste aparelho. Desinstalar o app apaga a agenda.</Text>
    </View>
  );
}

const s = themed(() => ({
  nav: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mes: { flex: 1, fontFamily: fonts.bold, fontSize: 16, color: colors.ink, textAlign: 'center' },
  seta: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.chip, alignItems: 'center', justifyContent: 'center' },
  setaT: { fontFamily: fonts.bold, fontSize: 24, color: colors.ink, marginTop: -3 },
  semana: { flexDirection: 'row', gap: 6 },
  dia: { flex: 1, minHeight: 72, borderRadius: 16, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', gap: 2 },
  diaSel: { backgroundColor: colors.accent },
  diaSem: { fontFamily: fonts.semi, fontSize: 11, color: colors.muted },
  diaNum: { fontFamily: fonts.display, fontSize: 18, color: colors.ink },
  diaSelT: { color: '#fff' },
  ponto: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent },
  sec: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink, marginTop: 4 },
  aula: { flexDirection: 'row', gap: 14, backgroundColor: colors.card, borderRadius: 20, paddingHorizontal: 16 },
  barra: { width: 6, borderRadius: 3, marginVertical: 12 },
  nome: { fontFamily: fonts.bold, fontSize: 15, color: colors.ink },
  meta: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  tag: { fontFamily: fonts.bold, fontSize: 10, letterSpacing: 0.5, color: colors.muted },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  caixa: { width: 28, height: 28, borderRadius: 8, borderWidth: 2, borderColor: colors.muted, alignItems: 'center', justifyContent: 'center' },
  caixaOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  check: { color: '#fff', fontFamily: fonts.bold, fontSize: 16, marginTop: -2 },
  lixo: { minHeight: 44, paddingHorizontal: 8, justifyContent: 'center' },
  lixoT: { fontFamily: fonts.semi, fontSize: 12, color: colors.dangerInk },
  input: { minHeight: 48, borderRadius: 14, backgroundColor: colors.chip, paddingHorizontal: 14, fontFamily: fonts.body, fontSize: 15, color: colors.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  opt: { minHeight: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: colors.chip, justifyContent: 'center' },
  optOn: { backgroundColor: colors.accent },
  optT: { fontFamily: fonts.semi, fontSize: 13, color: colors.ink },
  optOnT: { color: '#fff' },
  acoes: { flexDirection: 'row', gap: 8, marginTop: 4 },
  btn: { minHeight: 48, paddingHorizontal: 20, borderRadius: 24, backgroundColor: colors.chip, alignItems: 'center', justifyContent: 'center' },
  btnPrim: { backgroundColor: colors.accent },
  btnT: { fontFamily: fonts.bold, fontSize: 14, color: colors.ink },
  btnPrimT: { fontFamily: fonts.bold, fontSize: 14, color: '#fff' },
  nota: { fontFamily: fonts.body, fontSize: 12, color: colors.muted, textAlign: 'center' },
}));
