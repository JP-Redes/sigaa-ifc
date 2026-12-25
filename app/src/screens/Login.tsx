import React, { useEffect, useRef, useState } from 'react';
import { Animated, Image, KeyboardAvoidingView, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { entrar, esquecerCredenciais, lerCredenciais, salvarCredenciais, temApi } from '../data/api';
import { Entrada, useSacudir } from '../components/anim';
import { Botao, Rotulo } from '../components/ui';
import { IconeAlerta, IconeOlho, IconeOlhoFechado } from '../components/Icons';
import { VERSAO_APP } from '../data/atualizacao';
import { Mural } from '../components/Mural';
import { StatusSigaa } from '../data/types';
import { colors, fonts, RAIO, themed, useTema } from '../theme';

type Props = { aoEntrar: () => void; status?: StatusSigaa | null; verificarStatus?: () => Promise<void> };

export default function Login({ aoEntrar, status = null, verificarStatus }: Props) {
  // SIGAA fora do ar ou manutenção com login travado: no lugar do formulário, o mural (nem tenta entrar)
  const bloqueado = !!status?.loginBloqueado && temApi();
  const [verificando, setVerificando] = useState(false);
  const verificar = async () => { setVerificando(true); try { await verificarStatus?.(); } finally { setVerificando(false); } };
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
      <Entrada deslocamento={16} style={s.top}>
        <View style={escuro ? s.logoPlaca : undefined}>
          <Image source={require('../assets/logo-ifc.png')} style={s.logoImg} resizeMode="contain" accessibilityLabel="Logo do IFC" />
        </View>
        <Text style={s.title} accessibilityRole="header">SIGAA IFC</Text>
        <Text style={s.sub}>{bloqueado ? 'O login está indisponível no momento.' : 'Entre com o mesmo usuário e senha do SIGAA.'}</Text>
      </Entrada>

      {/* aviso antecipado (manutenção programada) aparece também com o login liberado */}
      {(bloqueado || !!status?.avisos.length) && <Mural status={status} logado={false} />}

      {bloqueado && (
        <Botao label="Verificar de novo" secundario carregando={verificando} onPress={verificar} />
      )}
      {!bloqueado && (

      <Entrada atraso={100} deslocamento={16}>
      <Animated.View style={[s.form, tremor]}>
        <View style={{ gap: 6 }}>
          <Text style={s.label}>Usuário</Text>
          <TextInput value={usuario} onChangeText={setUsuario} style={s.input} autoCapitalize="none" autoCorrect={false} maxLength={64} spellCheck={false}
            textContentType="username" autoComplete="username" returnKeyType="next" onSubmitEditing={() => senhaRef.current?.focus()}
            accessibilityLabel="Usuário" />
        </View>
        <View style={{ gap: 6 }}>
          <Text style={s.label}>Senha</Text>
          <View style={s.senhaCampo}>
            <TextInput ref={senhaRef} value={senha} onChangeText={setSenha} style={s.senhaInput} secureTextEntry={!mostrar}
              autoCapitalize="none" autoCorrect={false} spellCheck={false} maxLength={128} textContentType="password" autoComplete="password"
              returnKeyType="go" onSubmitEditing={enviar} accessibilityLabel="Senha" />
            <Pressable onPress={() => setMostrar(!mostrar)} accessibilityRole="button" accessibilityLabel={mostrar ? 'Ocultar senha' : 'Mostrar senha'} style={s.olho} hitSlop={4}>
              {mostrar ? <IconeOlhoFechado color={colors.muted} /> : <IconeOlho color={colors.muted} />}
            </Pressable>
          </View>
        </View>

        <Pressable onPress={() => trocarLembrar(!lembrar)} accessibilityRole="switch" accessibilityState={{ checked: lembrar }}
          accessibilityLabel="Salvar senha neste celular" style={s.lembrar}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={s.lembrarT}>Salvar senha neste celular</Text>
            <Rotulo>Fica guardada só no cofre do aparelho, protegida pelo bloqueio de tela. Desligue para apagar.</Rotulo>
          </View>
          <Switch value={lembrar} onValueChange={trocarLembrar} importantForAccessibility="no-hide-descendants"
            trackColor={{ true: colors.primary, false: colors.line }} thumbColor="#fff" ios_backgroundColor={colors.line} />
        </Pressable>

        {erro && (
          <Entrada key={erro}>
            <View style={s.erro} accessibilityLiveRegion="polite">
              <IconeAlerta color={colors.danger} size={20} />
              <Text style={s.erroT}>{erro}</Text>
            </View>
          </Entrada>
        )}

        <Botao label="Entrar" onPress={enviar} carregando={carregando} style={{ marginTop: 4 }} />
        {!temApi() && (
          <>
            <Botao label="Ver demonstração" secundario onPress={aoEntrar} />
            <Rotulo>Modo demonstração: sem servidor configurado, o app mostra dados fictícios.</Rotulo>
          </>
        )}
      </Animated.View>
      </Entrada>
      )}
      <Rotulo style={{ textAlign: 'center' }}>App não oficial · versão {VERSAO_APP}</Rotulo>
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = themed(() => ({
  root: { flexGrow: 1, paddingHorizontal: 24, paddingVertical: 32, justifyContent: 'center', gap: 32 },
  top: { alignItems: 'flex-start', gap: 6 },
  logoImg: { width: 180, height: 58, marginBottom: 12 },
  logoPlaca: { alignSelf: 'flex-start', backgroundColor: '#fff', borderRadius: RAIO, padding: 10 },
  title: { fontFamily: fonts.bold, fontSize: 32, letterSpacing: -0.4, color: colors.ink },
  sub: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 22, color: colors.muted },
  form: { gap: 18 },
  label: { fontFamily: fonts.semi, fontSize: 14, color: colors.ink },
  input: { minHeight: 52, backgroundColor: colors.surface, borderRadius: RAIO, paddingHorizontal: 16, fontFamily: fonts.medium, fontSize: 16, color: colors.ink },
  senhaCampo: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: RAIO },
  senhaInput: { flex: 1, minWidth: 0, minHeight: 52, paddingHorizontal: 16, fontFamily: fonts.medium, fontSize: 16, color: colors.ink },
  olho: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
  lembrar: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 4 },
  lembrarT: { fontFamily: fonts.semi, fontSize: 15, color: colors.ink },
  erro: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.dangerBg, borderRadius: RAIO, padding: 14 },
  erroT: { flex: 1, fontFamily: fonts.semi, fontSize: 14, lineHeight: 20, color: colors.danger },
}));
