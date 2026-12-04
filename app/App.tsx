import { ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Appearance, BackHandler, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Inter_400Regular, Inter_600SemiBold, Inter_700Bold, useFonts } from '@expo-google-fonts/inter';
import { SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { carregarDados, carregarDetalhes, carregarDetalhesSemestre, carregarSemestres, lerLocal, lerToken, sair, SessaoExpirada, temApi } from './src/data/api';
import { limparCache } from './src/data/arquivos';
import Login from './src/screens/Login';
import { Dados, DetalheTurma as DetTurma, Semestres } from './src/data/types';
import { aplicarTema, colors, fonts, TemaContext, themed } from './src/theme';
import { IconBook, IconChart, IconClock, IconHome, IconUser, IconCalendar } from './src/components/Icons';
import Home from './src/screens/Home';
import { DetalheTurma, ListaTurmas } from './src/screens/Turmas';
import Tarefas from './src/screens/Tarefas';
import Notas from './src/screens/Notas';
import Frequencia from './src/screens/Frequencia';
import Perfil from './src/screens/Perfil';
import Agenda from './src/screens/Agenda';
import { Chip } from './src/components/ui';
import { SeletorSemestre } from './src/components/SeletorSemestre';
import { Entrada, Toque, useEscalaAtiva } from './src/components/anim';

type Aba = 'home' | 'turmas' | 'agenda' | 'notas' | 'frequencia' | 'tarefas' | 'perfil';
const ABAS: { id: Aba; label: string; Icon: typeof IconHome }[] = [
  { id: 'home', label: 'Início', Icon: IconHome },
  { id: 'turmas', label: 'Turmas', Icon: IconBook },
  { id: 'agenda', label: 'Agenda', Icon: IconCalendar },
  { id: 'notas', label: 'Notas', Icon: IconChart },
  { id: 'frequencia', label: 'Frequência', Icon: IconClock },
  { id: 'perfil', label: 'Perfil', Icon: IconUser },
];

function Shell() {
  const insets = useSafeAreaInsets();
  const [aba, setAba] = useState<Aba>('home');
  const [turmaId, setTurmaId] = useState<string | null>(null);
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  // Começa no login: ele não depende da API, então aparece de imediato. Se houver token salvo, entra direto.
  const [logado, setLogado] = useState(false);
  const [detalhes, setDetalhes] = useState<DetTurma[] | null>(null);
  const [erroDet, setErroDet] = useState<string | null>(null);
  const [atualizando, setAtualizando] = useState(false);
  /** Aviso discreto quando a atualização falha mas há dados salvos na tela. */
  const [aviso, setAviso] = useState<string | null>(null);
  const rolagem = useRef<ComponentRef<typeof ScrollView>>(null);
  // Semestre mostrado na aba Turmas: null = o atual (dados do portal); outro = turmas anteriores do SIGAA.
  const [semestre, setSemestre] = useState<string | null>(null);
  const [semestres, setSemestres] = useState<Semestres | null>(null);
  const [seletor, setSeletor] = useState(false);
  const [carregandoSem, setCarregandoSem] = useState(false);
  const [erroSem, setErroSem] = useState<string | null>(null);
  const [detSem, setDetSem] = useState<Record<string, DetTurma[]>>({});
  const [erroDetSem, setErroDetSem] = useState<Record<string, string>>({});
  const temDados = useRef(false), temDetalhes = useRef(false);
  temDados.current = !!dados;
  temDetalhes.current = !!detalhes;

  /** `novo`: puxar para atualizar (ignora o cache do servidor). Com dados na tela, nada some enquanto atualiza. */
  const carregar = useCallback(async (novo = false) => {
    setErro(null); setErroDet(null); setAviso(null);
    if (!temDados.current) { setDetalhes(null); temDetalhes.current = false; }
    const expirou = (e: unknown) => { if (e instanceof SessaoExpirada) { setDados(null); setDetalhes(null); setLogado(false); return true; } return false; };
    try {
      setDados(await carregarDados(novo));
    } catch (e) {
      if (expirou(e)) return;
      if (temDados.current) setAviso((e as Error).message); else setErro((e as Error).message);
      return;
    }
    try { setDetalhes(await carregarDetalhes(novo)); } catch (e) {
      if (expirou(e)) return;
      if (temDetalhes.current) setAviso((e as Error).message); else setErroDet((e as Error).message);
    }
  }, []);

  const expirouSemestre = (e: unknown) => {
    if (e instanceof SessaoExpirada) { setSeletor(false); setDados(null); setDetalhes(null); setLogado(false); return true; }
    return false;
  };

  const buscarSemestres = () => {
    setCarregandoSem(true); setErroSem(null);
    carregarSemestres().then(setSemestres).catch((e: Error) => { if (!expirouSemestre(e)) setErroSem(e.message); }).finally(() => setCarregandoSem(false));
  };
  const abrirSeletor = () => { setSeletor(true); if (!semestres && !carregandoSem) buscarSemestres(); };

  const buscarDetalhesSemestre = (sem: string, novo = false) => {
    setErroDetSem((e) => { const { [sem]: _, ...resto } = e; return resto; });
    return carregarDetalhesSemestre(sem, novo)
      .then((d) => setDetSem((x) => ({ ...x, [sem]: d })))
      .catch((e: Error) => { if (!expirouSemestre(e)) setErroDetSem((x) => ({ ...x, [sem]: e.message })); });
  };

  /** Escolher um semestre leva para a aba Turmas já com as turmas dele; o atual volta aos dados do portal. */
  const escolherSemestre = (sem: string) => {
    setSeletor(false);
    const ehAtual = sem === (semestres?.atual || dados?.aluno.semestre);
    setSemestre(ehAtual ? null : sem);
    setTurmaId(null); setAba('turmas');
    if (!ehAtual && !detSem[sem]) buscarDetalhesSemestre(sem);
  };

  const atualizar = useCallback(async () => {
    setAtualizando(true);
    try {
      await Promise.all([carregar(true), ...(semestre && aba === 'turmas' ? [buscarDetalhesSemestre(semestre, true)] : [])]);
    } finally { setAtualizando(false); }
  }, [carregar, semestre, aba]);

  useEffect(() => {
    if (!temApi()) return;
    limparCache();
    lerToken().then(async (t) => {
      if (!t) return;
      // mostra na hora o que ficou salvo da última vez e atualiza por trás
      const l = await lerLocal();
      if (l?.dados) { setDados(l.dados); if (l.detalhes) setDetalhes(l.detalhes); }
      setLogado(true);
      carregar();
    });
  }, [carregar]);

  const aoEntrar = () => { setLogado(true); carregar(); };
  const deslogar = async () => {
    await sair(); await limparCache(true);
    setDados(null); setDetalhes(null); setAba('home'); setTurmaId(null);
    setSemestre(null); setSemestres(null); setDetSem({}); setErroDetSem({});
    setLogado(false);
  };

  // turmas do Início são sempre do semestre atual
  const abrirTurma = (id: string) => { setSemestre(null); setAba('turmas'); setTurmaId(id); };
  const ir = (a: Aba) => { setAba(a); setTurmaId(null); };

  // Trocar de tela volta ao topo (o ScrollView é o mesmo para todas as abas).
  useEffect(() => { rolagem.current?.scrollTo({ y: 0, animated: false }); }, [aba, turmaId, semestre]);

  // Botão voltar do Android: sai da turma, depois volta ao Início; só então fecha o app.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!logado) return false;
      if (turmaId) { setTurmaId(null); return true; }
      if (aba !== 'home') { ir('home'); return true; }
      return false;
    });
    return () => sub.remove();
  }, [logado, aba, turmaId]);

  if (!logado) return <Login aoEntrar={aoEntrar} />;
  if (erro) return (
    <View style={s.center}>
      <Text style={s.err}>{erro}</Text>
      <Pressable onPress={() => carregar()} accessibilityRole="button" style={s.retry}><Text style={s.retryText}>Tentar de novo</Text></Pressable>
    </View>
  );
  if (!dados) return <View style={s.center}><ActivityIndicator color={colors.accent} /></View>;

  const semAtual = dados.aluno.semestre;
  const semMostrado = semestre ?? semAtual;
  const turmasSem = semestre ? semestres?.semestres.find((x) => x.semestre === semestre)?.turmas ?? [] : dados.turmas;
  const detalhesSem = semestre ? detSem[semestre] ?? null : detalhes;

  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      <ScrollView ref={rolagem} contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={atualizando} onRefresh={atualizar} colors={[colors.accent]} tintColor={colors.accent} progressBackgroundColor={colors.card} />}>
        {aviso && (
          <Entrada>
            <Pressable onPress={() => setAviso(null)} accessibilityRole="button" accessibilityLabel={`${aviso}. Toque para fechar`} style={s.aviso}>
              <Text style={s.avisoText}>Não deu para atualizar agora: {aviso}</Text>
            </Pressable>
          </Entrada>
        )}
        {/* a key muda a cada troca de tela: a tela nova entra com animação */}
        <Entrada key={`${aba}|${turmaId ?? ''}|${semestre ?? ''}`} deslocamento={16}>
        {aba === 'home' && <Home dados={dados} abrirTurma={abrirTurma} verTarefas={() => ir('tarefas')} semestre={semMostrado} trocarSemestre={abrirSeletor} />}
        {aba === 'turmas' && (turmaId
          ? <DetalheTurma turmas={turmasSem} tarefas={semestre ? [] : dados.tarefas} id={turmaId} detalhes={detalhesSem}
              erroDetalhes={semestre ? erroDetSem[semestre] : null} voltar={() => setTurmaId(null)} />
          : <ListaTurmas turmas={turmasSem} semestre={semMostrado} ehAtual={!semestre} semestreAtual={semAtual}
              abrir={setTurmaId} trocarSemestre={abrirSeletor} voltarAoAtual={() => escolherSemestre(semAtual)} />)}
        {aba === 'agenda' && <Agenda dados={dados} />}
        {aba === 'notas' && <Notas dados={dados} detalhes={detalhes} />}
        {aba === 'frequencia' && <Frequencia dados={dados} detalhes={detalhes} erro={erroDet} />}
        {aba === 'tarefas' && <><Chip label="← Início" onPress={() => ir('home')} /><View style={{ height: 12 }} /><Tarefas dados={dados} /></>}
        {aba === 'perfil' && <Perfil dados={dados} aoSair={deslogar} />}
        </Entrada>
      </ScrollView>
      <SeletorSemestre visivel={seletor} semestres={semestres} selecionado={semMostrado} carregando={carregandoSem} erro={erroSem}
        onEscolher={escolherSemestre} onFechar={() => setSeletor(false)} onTentar={buscarSemestres} />
      <View style={[s.tabs, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        {ABAS.map(({ id, label, Icon }) => (
          <Aba key={id} label={label} Icon={Icon} ativa={aba === id || (id === 'home' && aba === 'tarefas')} onPress={() => ir(id)} />
        ))}
      </View>
    </View>
  );
}

/** Item da barra de abas: o ícone da aba ativa cresce com uma mola e ganha uma pílula de fundo. */
function Aba({ label, Icon, ativa, onPress }: { label: string; Icon: typeof IconHome; ativa: boolean; onPress: () => void }) {
  const escala = useEscalaAtiva(ativa);
  const cor = ativa ? colors.accent : colors.muted;
  return (
    <Toque onPress={onPress} accessibilityRole="tab" accessibilityState={{ selected: ativa }} accessibilityLabel={label} style={s.tab} escala={0.92}>
      <Animated.View style={[s.tabIcone, ativa && s.tabIconeAtivo, { transform: [{ scale: escala }] }]}>
        <Icon color={cor} />
      </Animated.View>
      <Text style={[s.tabLabel, { color: cor }]}>{label}</Text>
    </Toque>
  );
}

export default function App() {
  const [ok] = useFonts({ Inter_400Regular, Inter_600SemiBold, Inter_700Bold, SpaceGrotesk_700Bold });
  // Começa pelo tema do sistema; a escolha feita na chave do Perfil fica guardada no aparelho.
  const [escuro, setEscuro] = useState(() => { const e = Appearance.getColorScheme() === 'dark'; aplicarTema(e); return e; });
  useEffect(() => {
    SecureStore.getItemAsync('tema').then((v) => { if (v) { aplicarTema(v === 'escuro'); setEscuro(v === 'escuro'); } }).catch(() => {});
  }, []);
  const alternar = () => {
    const novo = !escuro;
    aplicarTema(novo);
    setEscuro(novo);
    SecureStore.setItemAsync('tema', novo ? 'escuro' : 'claro').catch(() => {});
  };
  if (!ok) return null;
  return (
    <TemaContext.Provider value={{ escuro, alternar }}>
      <SafeAreaProvider>
        <StatusBar style={escuro ? 'light' : 'dark'} />
        <Shell />
      </SafeAreaProvider>
    </TemaContext.Provider>
  );
}

const s = themed(() => ({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: 20, paddingBottom: 24 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  retry: { marginTop: 16, minHeight: 48, paddingHorizontal: 20, borderRadius: 16, backgroundColor: colors.accent, justifyContent: 'center' },
  retryText: { fontFamily: fonts.bold, color: '#fff' },
  aviso: { backgroundColor: colors.warnBg, borderRadius: 16, padding: 12, marginBottom: 12 },
  avisoText: { fontFamily: fonts.body, fontSize: 13, color: colors.ink },
  err: { fontFamily: fonts.semi, color: colors.dangerInk, textAlign: 'center', paddingHorizontal: 32, fontSize: 15, lineHeight: 22 },
  tabs: { flexDirection: 'row', backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 8, paddingHorizontal: 8 },
  tab: { flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', gap: 3 },
  tabLabel: { fontFamily: fonts.semi, fontSize: 11 },
  tabIcone: { paddingHorizontal: 14, paddingVertical: 3, borderRadius: 999 },
  tabIconeAtivo: { backgroundColor: colors.chip },
}));
