import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Image, KeyboardAvoidingView, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { entrar, esquecerCredenciais, lerCredenciais, salvarCredenciais, temApi } from '../data/api';
import { Entrada, Toque, useSacudir } from '../components/anim';
import { colors, fonts, themed, useTema } from '../theme';

export default function Login({ aoEntrar }: { aoEntrar: () => void }) {
  const { escuro } = useTema();
  const [usuario, setUsuario] = useState('');
  const [senha, setSenha] = useState('');
  const [mostrar, setMostrar] = useState(false);
  const [lembrar, setLembrar] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const senhaRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const { estilo: tremor, sacudir } = useSacudir();

  // senha salva antes: preenche os campos e deixa a chave ligada
  useEffect(() => {
    lerCredenciais().then((c) => {
      if (!c) return;
      setUsuario((u) => u || c.usuario);
      setSenha((s) => s || c.senha);
      setLembrar(true);
    });
  }, []);

  function trocarLembrar(v: boolean) {
    setLembrar(v);
    if (!v) esquecerCredenciais(); // desligou: apaga do aparelho na hora
  }

  async function enviar() {
    if (!usuario.trim() || !senha) { setErro('Informe usuário e senha'); sacudir(); return; }
    setCarregando(true); setErro(null);
    try {
      await entrar(usuario.trim(), senha);
      // só guarda depois de o SIGAA aceitar: senha errada nunca fica salva
      if (lembrar && temApi()) await salvarCredenciais({ usuario: usuario.trim(), senha }).catch(() => {});
      else await esquecerCredenciais();
      setSenha('');
      aoEntrar();
    } catch (e) { setErro((e as Error).message); sacudir(); }
    finally { setCarregando(false); }
  }

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: colors.bg }}>
    <ScrollView contentContainerStyle={s.root} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}>
      <Entrada deslocamento={20} style={s.top}>
        <View style={escuro ? s.logoPlaca : undefined}>
          <Image source={require('../assets/logo-ifc.png')} style={s.logoImg} resizeMode="contain" accessibilityLabel="Logo do IFC" />
        </View>
        <Text style={s.title}>SIGAA IFC</Text>
        <Text style={s.sub}>Entre com o mesmo usuário e senha do SIGAA.</Text>
      </Entrada>

      <Entrada atraso={120} deslocamento={20}>
      <Animated.View style={[s.form, tremor]}>
        <Text style={s.label}>Usuário</Text>
        <TextInput value={usuario} onChangeText={setUsuario} style={s.input} autoCapitalize="none" autoCorrect={false} maxLength={64} spellCheck={false}
          textContentType="username" autoComplete="username" returnKeyType="next" onSubmitEditing={() => senhaRef.current?.focus()}
          accessibilityLabel="Usuário" />
        <Text style={s.label}>Senha</Text>
        <View style={s.senhaRow}>
          <TextInput ref={senhaRef} value={senha} onChangeText={setSenha} style={[s.input, { flex: 1, minWidth: 0 }]} secureTextEntry={!mostrar}
            autoCapitalize="none" autoCorrect={false} spellCheck={false} maxLength={128} textContentType="password" autoComplete="password"
            returnKeyType="go" onSubmitEditing={enviar} accessibilityLabel="Senha" />
          <Pressable onPress={() => setMostrar(!mostrar)} accessibilityRole="button" accessibilityLabel={mostrar ? 'Ocultar senha' : 'Mostrar senha'} style={s.olho}>
            <Text style={s.olhoText}>{mostrar ? 'Ocultar' : 'Mostrar'}</Text>
          </Pressable>
        </View>
        <Text style={s.dica}>A senha diferencia maiúsculas de minúsculas.</Text>

        <Pressable onPress={() => trocarLembrar(!lembrar)} accessibilityRole="switch" accessibilityState={{ checked: lembrar }}
          accessibilityLabel="Salvar senha neste celular" style={s.lembrar}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={s.lembrarT}>Salvar senha neste celular</Text>
            <Text style={s.dica}>Fica guardada só no cofre do aparelho, protegida pelo bloqueio de tela. Desligue para apagar.</Text>
          </View>
          <Switch value={lembrar} onValueChange={trocarLembrar} importantForAccessibility="no-hide-descendants"
            trackColor={{ true: colors.accent, false: colors.muted }} thumbColor="#fff" ios_backgroundColor={colors.muted} />
        </Pressable>

        {erro && <Entrada key={erro}><Text style={s.erro} accessibilityLiveRegion="polite">{erro}</Text></Entrada>}

        <Toque onPress={enviar} disabled={carregando} accessibilityRole="button" style={[s.btn, carregando && { opacity: 0.7 }]}>
          {carregando ? <ActivityIndicator color="#fff" /> : <Text style={s.btnText}>Entrar</Text>}
        </Toque>
        {!temApi() && (
          <>
            <Toque onPress={aoEntrar} accessibilityRole="button" style={s.btnSec}><Text style={s.btnSecText}>Ver demonstração</Text></Toque>
            <Text style={s.demo}>Modo demonstração: sem servidor configurado, o app mostra dados fictícios.</Text>
          </>
        )}
      </Animated.View>
      </Entrada>
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = themed(() => ({
  root: { flexGrow: 1, padding: 24, justifyContent: 'center', gap: 28 },
  top: { alignItems: 'flex-start', gap: 8 },
  logoImg: { width: 200, height: 64, marginBottom: 8 },
  logoPlaca: { alignSelf: 'flex-start', backgroundColor: '#fff', borderRadius: 16, padding: 10 },
  title: { fontFamily: fonts.display, fontSize: 32, color: colors.ink },
  sub: { fontFamily: fonts.body, fontSize: 15, color: colors.muted },
  form: { gap: 8 },
  label: { fontFamily: fonts.semi, fontSize: 13, color: colors.ink, marginTop: 8 },
  input: { minHeight: 52, backgroundColor: colors.card, borderRadius: 16, paddingHorizontal: 16, fontFamily: fonts.body, fontSize: 16, color: colors.ink },
  senhaRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  olho: { minHeight: 52, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 16, backgroundColor: colors.chip },
  olhoText: { fontFamily: fonts.semi, fontSize: 13, color: colors.ink },
  dica: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  lembrar: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: 16, padding: 14, marginTop: 8, minHeight: 56 },
  lembrarT: { fontFamily: fonts.semi, fontSize: 14, color: colors.ink },
  erro: { fontFamily: fonts.semi, fontSize: 14, color: colors.dangerInk, backgroundColor: colors.dangerBg, borderRadius: 12, padding: 12, overflow: 'hidden' },
  btn: { minHeight: 56, borderRadius: 18, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  btnSec: { minHeight: 52, borderRadius: 18, backgroundColor: colors.chip, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  btnSecText: { fontFamily: fonts.bold, fontSize: 15, color: colors.ink },
  btnText: { fontFamily: fonts.bold, fontSize: 16, color: '#fff' },
  demo: { fontFamily: fonts.body, fontSize: 12, color: colors.muted, marginTop: 8 },
}));
