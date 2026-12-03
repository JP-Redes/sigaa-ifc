import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Appearance, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Inter_400Regular, Inter_600SemiBold, Inter_700Bold, useFonts } from '@expo-google-fonts/inter';
import { SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { carregarDados, carregarDetalhes, lerToken, sair, SessaoExpirada, temApi } from './src/data/api';
import { limparCache } from './src/data/arquivos';
import Login from './src/screens/Login';
import { Dados, DetalheTurma as DetTurma } from './src/data/types';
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
  const [logado, setLogado] = useState<boolean | null>(false);
  const [detalhes, setDetalhes] = useState<DetTurma[] | null>(null);
  const [erroDet, setErroDet] = useState<string | null>(null);

  const carregar = () => {
    setErro(null); setDados(null);
    setDetalhes(null); setErroDet(null);
    carregarDados().then((d) => {
      setDados(d);
      carregarDetalhes().then(setDetalhes).catch((e: Error) => { if (e instanceof SessaoExpirada) setLogado(false); else setErroDet(e.message); });
    }).catch((e: Error) => {
      if (e instanceof SessaoExpirada) setLogado(false); else setErro(e.message);
    });
  };

  useEffect(() => {
    if (!temApi()) { setLogado(false); return; }
    limparCache(); lerToken().then((t) => { if (t) { setLogado(true); carregar(); } });
  }, []);

  const aoEntrar = () => { setLogado(true); carregar(); };
  const deslogar = async () => { await sair(); await limparCache(true); setDados(null); setAba('home'); setTurmaId(null); setLogado(false); };

  const abrirTurma = (id: string) => { setAba('turmas'); setTurmaId(id); };
  const ir = (a: Aba) => { setAba(a); setTurmaId(null); };

  if (logado === null) return <View style={s.center}><ActivityIndicator color={colors.accent} /></View>;
  if (!logado) return <Login aoEntrar={aoEntrar} />;
  if (erro) return (
    <View style={s.center}>
      <Text style={s.err}>{erro}</Text>
      <Pressable onPress={carregar} accessibilityRole="button" style={s.retry}><Text style={s.retryText}>Tentar de novo</Text></Pressable>
    </View>
  );
  if (!dados) return <View style={s.center}><ActivityIndicator color={colors.accent} /></View>;

  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        {aba === 'home' && <Home dados={dados} abrirTurma={abrirTurma} verTarefas={() => ir('tarefas')} />}
        {aba === 'turmas' && (turmaId
          ? <DetalheTurma dados={dados} id={turmaId} detalhes={detalhes} voltar={() => setTurmaId(null)} />
          : <ListaTurmas dados={dados} abrir={setTurmaId} />)}
        {aba === 'agenda' && <Agenda dados={dados} />}
        {aba === 'notas' && <Notas dados={dados} detalhes={detalhes} />}
        {aba === 'frequencia' && <Frequencia dados={dados} detalhes={detalhes} erro={erroDet} />}
        {aba === 'tarefas' && <><Chip label="← Início" onPress={() => ir('home')} /><View style={{ height: 12 }} /><Tarefas dados={dados} /></>}
        {aba === 'perfil' && <Perfil dados={dados} aoSair={deslogar} />}
      </ScrollView>
      <View style={[s.tabs, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        {ABAS.map(({ id, label, Icon }) => {
          const ativa = aba === id || (id === 'home' && aba === 'tarefas');
          const cor = ativa ? colors.accent : colors.muted;
          return (
            <Pressable key={id} onPress={() => ir(id)} accessibilityRole="button" accessibilityLabel={label} style={s.tab}>
              <Icon color={cor} />
              <Text style={[s.tabLabel, { color: cor }]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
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
  err: { fontFamily: fonts.semi, color: colors.dangerInk, textAlign: 'center', paddingHorizontal: 32, fontSize: 15, lineHeight: 22 },
  tabs: { flexDirection: 'row', backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 8, paddingHorizontal: 8 },
  tab: { flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', gap: 3 },
  tabLabel: { fontFamily: fonts.semi, fontSize: 11 },
}));
