import { ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Appearance, AppState, BackHandler, Linking, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
// Só os pesos usados (importar do pacote inteiro embutiria também os que o app não usa).
import { useFonts } from 'expo-font';
import { Manrope_400Regular } from '@expo-google-fonts/manrope/400Regular';
import { Manrope_500Medium } from '@expo-google-fonts/manrope/500Medium';
import { Manrope_600SemiBold } from '@expo-google-fonts/manrope/600SemiBold';
import { Manrope_700Bold } from '@expo-google-fonts/manrope/700Bold';
import { Manrope_800ExtraBold } from '@expo-google-fonts/manrope/800ExtraBold';
import { carregarDados, carregarStatus, carregarDetalhes, carregarDetalhesSemestre, carregarSemestres, lerLocal, lerToken, ouvirExpiracao, sair, SessaoExpirada, temApi } from './src/data/api';
import { limparCache } from './src/data/arquivos';
import Login from './src/screens/Login';
import { Dados, DetalheTurma as DetTurma, Semestres, StatusSigaa } from './src/data/types';
import { Mural, temMural } from './src/components/Mural';
import { aplicarTema, colors, fonts, TemaContext, themed } from './src/theme';
import { IconeAgenda, IconeBoletim, IconeInicio, IconePerfil, IconeTurmas } from './src/components/Icons';
import Home from './src/screens/Home';
import { DetalheTurma, ListaTurmas, SecaoTurma } from './src/screens/Turmas';
import Tarefas from './src/screens/Tarefas';
import Boletim from './src/screens/Boletim';
import Perfil, { ResultadoBusca } from './src/screens/Perfil';
import Agenda from './src/screens/Agenda';
import { Botao } from './src/components/ui';
import { SeletorSemestre } from './src/components/SeletorSemestre';
import { AvisoAtualizacao, NovidadesVersao } from './src/components/AvisoAtualizacao';
import { adiarAtualizacao, Atualizacao, compararVersoes, INTERVALO_VERIFICACAO_MS, marcarNovidadesVistas, notasDaVersao, novidadesNaoVistas, ultimaVersao, verificarAtualizacao, VERSAO_APP } from './src/data/atualizacao';
import { Entrada, Toque, useEscalaAtiva } from './src/components/anim';

type Aba = 'home' | 'turmas' | 'agenda' | 'boletim' | 'tarefas' | 'perfil';
const ABAS: { id: Aba; label: string; Icon: typeof IconeInicio }[] = [
  { id: 'home', label: 'Início', Icon: IconeInicio },
  { id: 'turmas', label: 'Turmas', Icon: IconeTurmas },
  { id: 'agenda', label: 'Agenda', Icon: IconeAgenda },
  { id: 'boletim', label: 'Boletim', Icon: IconeBoletim },
  { id: 'perfil', label: 'Perfil', Icon: IconePerfil },
];

/**
 * Procura versão nova do app ao abrir e quando ele volta para a frente (no máximo a cada 6 h).
 * Funciona também na tela de login: quem está com uma versão velha precisa saber mesmo sem entrar.
 */
function useAtualizacao() {
  const [nova, setNova] = useState<Atualizacao | null>(null);
  /** Novidades desta versão: uma vez depois de atualizar, ou pelo Perfil. */
  const [novidades, setNovidades] = useState<string[] | null>(null);
  const ultima = useRef(0);
  useEffect(() => { novidadesNaoVistas().then((n) => { if (n) setNovidades(n); }).catch(() => {}); }, []);
  useEffect(() => {
    const checar = () => {
      if (Date.now() - ultima.current < INTERVALO_VERIFICACAO_MS) return;
      ultima.current = Date.now();
      verificarAtualizacao().then((a) => { if (a) setNova(a); }).catch(() => {});
    };
    checar();
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') checar(); });
    return () => sub.remove();
  }, []);
  const baixar = () => { if (nova) Linking.openURL(nova.url).catch(() => {}); setNova(null); };
  const adiar = () => { if (nova) adiarAtualizacao(nova.versao); setNova(null); };
  /** "Procurar atualização" no Perfil: ignora o "Agora não" e o intervalo. */
  const procurar = async (): Promise<ResultadoBusca> => {
    const u = await ultimaVersao();
    if (!u) return 'erro';
    if (compararVersoes(u.versao, VERSAO_APP) > 0) { setNova(u); return 'nova'; }
    return 'atual';
  };
  const fecharNovidades = () => { setNovidades(null); marcarNovidadesVistas(); };
  /** "Novidades desta versão" no Perfil. false: não deu para buscar (sem internet ou versão sem notas). */
  const verNovidades = async () => {
    const n = await notasDaVersao(VERSAO_APP);
    if (!n?.length) return false;
    setNovidades(n);
    return true;
  };
  return { nova, baixar, adiar, procurar, novidades, fecharNovidades, verNovidades };
}

/**
 * Estado do SIGAA (GET /status): ao abrir, ao voltar para o app e de tempos em tempos (a cada minuto enquanto ele
 * estiver fora, para liberar o login sozinho; a cada 10 min no resto). `aoVoltar` roda quando o SIGAA volta.
 */
function useStatusSigaa(aoVoltar: () => void) {
  const [status, setStatus] = useState<StatusSigaa | null>(null);
  const anterior = useRef<StatusSigaa | null>(null);
  const voltar = useRef(aoVoltar);
  voltar.current = aoVoltar;
  const verificar = useCallback(async () => {
    const st = await carregarStatus();
    if (!st) return; // servidor do app sem resposta: mantém o último estado conhecido
    if (anterior.current?.sigaa === 'fora' && st.sigaa === 'no-ar') voltar.current();
    anterior.current = st;
    setStatus(st);
  }, []);
  useEffect(() => {
    verificar();
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') verificar(); });
    return () => sub.remove();
  }, [verificar]);
  const fora = !!status && (status.sigaa === 'fora' || status.loginBloqueado);
  useEffect(() => {
    const t = setInterval(verificar, fora ? 60_000 : 10 * 60_000);
    return () => clearInterval(t);
  }, [verificar, fora]);
  return { status, verificar };
}

function Shell() {
  const insets = useSafeAreaInsets();
  const [aba, setAba] = useState<Aba>('home');
  const [turmaId, setTurmaId] = useState<string | null>(null);
  const [secaoTurma, setSecaoTurma] = useState<SecaoTurma>('aulas');
  const atualizacao = useAtualizacao();
  const recarregar = useRef<() => void>(() => {});
  const sigaa = useStatusSigaa(() => recarregar.current());
  const sigaaFora = sigaa.status?.sigaa === 'fora';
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

  /** Muda quando a sessão acaba: resposta que ainda estava a caminho não aparece para quem entrar depois. */
  const sessao = useRef(0);
  const mesmaSessao = () => { const minha = sessao.current; return () => minha === sessao.current; };
  /** Volta ao login sem deixar nada da conta na memória (o próximo a entrar pode ser outro aluno). */
  const encerrarTela = useCallback(() => {
    sessao.current++;
    setDados(null); setDetalhes(null); setErro(null); setErroDet(null); setAviso(null);
    setAba('home'); setTurmaId(null);
    setSemestre(null); setSemestres(null); setSeletor(false); setCarregandoSem(false); setErroSem(null); setDetSem({}); setErroDetSem({});
    setLogado(false);
  }, []);
  useEffect(() => ouvirExpiracao(encerrarTela), [encerrarTela]);

  /** `novo`: puxar para atualizar (ignora o cache do servidor). Com dados na tela, nada some enquanto atualiza. */
  const carregar = useCallback(async (novo = false) => {
    setErro(null); setErroDet(null); setAviso(null);
    if (!temDados.current) { setDetalhes(null); temDetalhes.current = false; }
    const valendo = mesmaSessao();
    try {
      const d = await carregarDados(novo);
      if (!valendo()) return;
      setDados(d);
    } catch (e) {
      if (!valendo() || e instanceof SessaoExpirada) return; // quem volta ao login é o encerrarTela
      if (temDados.current) setAviso((e as Error).message); else setErro((e as Error).message);
      return;
    }
    try {
      const d = await carregarDetalhes(novo);
      if (valendo()) setDetalhes(d);
    } catch (e) {
      if (!valendo() || e instanceof SessaoExpirada) return;
      if (temDetalhes.current) setAviso((e as Error).message); else setErroDet((e as Error).message);
    }
  }, []);

  const buscarSemestres = () => {
    setCarregandoSem(true); setErroSem(null);
    const valendo = mesmaSessao();
    carregarSemestres().then((x) => { if (valendo()) setSemestres(x); }).catch((e: Error) => { if (valendo()) setErroSem(e.message); })
      .finally(() => { if (valendo()) setCarregandoSem(false); });
  };
  const abrirSeletor = () => { setSeletor(true); if (!semestres && !carregandoSem) buscarSemestres(); };

  const buscarDetalhesSemestre = (sem: string, novo = false) => {
    setErroDetSem((e) => { const { [sem]: _, ...resto } = e; return resto; });
    const valendo = mesmaSessao();
    return carregarDetalhesSemestre(sem, novo)
      .then((d) => { if (valendo()) setDetSem((x) => ({ ...x, [sem]: d })); })
      .catch((e: Error) => { if (valendo()) setErroDetSem((x) => ({ ...x, [sem]: e.message })); });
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
    encerrarTela();
  };

  // turmas do Início são sempre do semestre atual
  const abrirTurma = (id: string, secao: SecaoTurma = 'aulas') => { setSemestre(null); setSecaoTurma(secao); setAba('turmas'); setTurmaId(id); };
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

  // o aviso de versão nova tem prioridade; as novidades da versão atual esperam ele fechar
  recarregar.current = () => { if (logado) carregar(); };
  const aviso_ = <>
    <AvisoAtualizacao atualizacao={atualizacao.nova} onBaixar={atualizacao.baixar} onAdiar={atualizacao.adiar} />
    <NovidadesVersao notas={atualizacao.nova ? null : atualizacao.novidades} onFechar={atualizacao.fecharNovidades} />
  </>;
  if (!logado) return <><Login aoEntrar={aoEntrar} status={sigaa.status} verificarStatus={sigaa.verificar} />{aviso_}</>;
  if (erro) return (
    <View style={s.center}>
      {temMural(sigaa.status) ? <View style={{ alignSelf: 'stretch' }}><Mural status={sigaa.status} logado /></View> : <Text style={s.err}>{erro}</Text>}
      <Botao label="Tentar de novo" onPress={() => carregar()} style={{ marginTop: 20, alignSelf: 'center' }} />
      {aviso_}
    </View>
  );
  if (!dados) return <View style={s.center}><ActivityIndicator color={colors.primaryInk} />{aviso_}</View>;

  const semAtual = dados.aluno.semestre;
  const semMostrado = semestre ?? semAtual;
  // do semestre atual: as em andamento (portal) e, por último, as que já encerraram
  const turmasSem = semestre ? semestres?.semestres.find((x) => x.semestre === semestre)?.turmas ?? [] : [...dados.turmas, ...(dados.encerradas ?? [])];
  const detalhesSem = semestre ? detSem[semestre] ?? null : detalhes;

  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      <ScrollView ref={rolagem} contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={atualizando} onRefresh={atualizar} colors={[colors.primary]} tintColor={colors.primaryInk} progressBackgroundColor={colors.bg} />}>
        {/* com o SIGAA fora, o mural do Início já explica: a faixa de "não deu para atualizar" seria repetida */}
        {aviso && !sigaaFora && (
          <Entrada>
            <Pressable onPress={() => setAviso(null)} accessibilityRole="button" accessibilityLabel={`${aviso}. Toque para fechar`} style={s.aviso}>
              <Text style={s.avisoText}>Não deu para atualizar agora: {aviso}</Text>
            </Pressable>
          </Entrada>
        )}
        {/* a key muda a cada troca de tela: a tela nova entra com animação */}
        <Entrada key={`${aba}|${turmaId ?? ''}|${semestre ?? ''}`} deslocamento={16}>
        {aba === 'home' && <Home dados={dados} detalhes={detalhes} verBoletim={() => ir('boletim')} abrirTurma={abrirTurma} verTarefas={() => ir('tarefas')} semestre={semMostrado} trocarSemestre={abrirSeletor} status={sigaa.status} />}
        {aba === 'turmas' && (turmaId
          ? <DetalheTurma turmas={turmasSem} tarefas={semestre ? [] : dados.tarefas} id={turmaId} detalhes={detalhesSem}
              erroDetalhes={semestre ? erroDetSem[semestre] : erroDet} secaoInicial={secaoTurma} voltar={() => setTurmaId(null)} />
          : <ListaTurmas turmas={turmasSem} detalhes={detalhesSem} semestre={semMostrado} ehAtual={!semestre} semestreAtual={semAtual} campus={dados.aluno.campus}
              abrir={(id) => { setSecaoTurma('aulas'); setTurmaId(id); }} trocarSemestre={abrirSeletor} voltarAoAtual={() => escolherSemestre(semAtual)} />)}
        {aba === 'agenda' && <Agenda dados={dados} />}
        {aba === 'boletim' && <Boletim dados={dados} detalhes={detalhes} erro={erroDet} abrirTurma={abrirTurma} />}
        {aba === 'tarefas' && <Tarefas dados={dados} voltar={() => ir('home')} abrirTurma={(id) => abrirTurma(id)} />}
        {aba === 'perfil' && <Perfil dados={dados} aoSair={deslogar} procurarAtualizacao={atualizacao.procurar} verNovidades={atualizacao.verNovidades} />}
        </Entrada>
      </ScrollView>
      <SeletorSemestre visivel={seletor} semestres={semestres} selecionado={semMostrado} carregando={carregandoSem} erro={erroSem}
        onEscolher={escolherSemestre} onFechar={() => setSeletor(false)} onTentar={buscarSemestres} />
      {aviso_}
      <View style={[s.tabs, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        {ABAS.map(({ id, label, Icon }) => (
          <Aba key={id} label={label} Icon={Icon} ativa={aba === id || (id === 'home' && aba === 'tarefas')} onPress={() => ir(id)} />
        ))}
      </View>
    </View>
  );
}

/** Item da barra de abas: o ícone da aba ativa cresce com uma mola e ganha uma pílula de fundo. */
function Aba({ label, Icon, ativa, onPress }: { label: string; Icon: typeof IconeInicio; ativa: boolean; onPress: () => void }) {
  const escala = useEscalaAtiva(ativa, 1.06);
  const cor = ativa ? colors.primaryInk : colors.muted;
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
  const [ok] = useFonts({ Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold });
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
  scroll: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 40 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg, padding: 32 },
  aviso: { backgroundColor: colors.surface, borderRadius: 14, padding: 14, marginBottom: 16, borderLeftWidth: 3, borderLeftColor: colors.amber },
  avisoText: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 19, color: colors.ink },
  err: { fontFamily: fonts.semi, color: colors.danger, textAlign: 'center', fontSize: 15, lineHeight: 22 },
  tabs: { flexDirection: 'row', backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 8, paddingHorizontal: 4 },
  tab: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 4 },
  tabLabel: { fontFamily: fonts.medium, fontSize: 12 },
  tabIcone: { width: 56, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 999 },
  tabIconeAtivo: { backgroundColor: colors.surface },
}));
