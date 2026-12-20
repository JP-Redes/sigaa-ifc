import { useState } from 'react';
import { ActivityIndicator, Switch, Text, View } from 'react-native';
import { Grupo, Iniciais, Linha, Numero, Rotulo, Secao, Titulo } from '../components/ui';
import { BarraAnimada } from '../components/anim';
import { IconeAtualizar, IconeCheck, IconeLua, IconeSair } from '../components/Icons';
import { Documentos } from '../components/PerfilExtras';
import { VERSAO_APP } from '../data/atualizacao';
import { Dados } from '../data/types';
import { colors, fonts, themed, useTema } from '../theme';
import { frase } from './Boletim';
import { media } from './Home';

export type ResultadoBusca = 'atual' | 'nova' | 'erro';
type Props = { dados: Dados; aoSair: () => void; procurarAtualizacao: () => Promise<ResultadoBusca>; verNovidades: () => Promise<boolean> };

const MSG: Record<ResultadoBusca, string> = { atual: 'Você está na versão mais recente.', nova: 'Há uma versão nova.', erro: 'Não deu para verificar agora. Confira a internet.' };

export default function Perfil({ dados, aoSair, procurarAtualizacao, verNovidades }: Props) {
  const [abrindoNotas, setAbrindoNotas] = useState(false);
  const [semNotas, setSemNotas] = useState(false);
  const novidades = async () => {
    if (abrindoNotas) return;
    setAbrindoNotas(true); setSemNotas(false);
    try { setSemNotas(!(await verNovidades())); } finally { setAbrindoNotas(false); }
  };
  const a = dados.aluno;
  const { escuro, alternar } = useTema();
  const [buscando, setBuscando] = useState(false);
  const [busca, setBusca] = useState<ResultadoBusca | null>(null);
  const integ = Math.max(0, Math.min(100, Number(a.integralizado) || 0));

  const procurar = async () => {
    if (buscando) return;
    setBuscando(true); setBusca(null);
    try { setBusca(await procurarAtualizacao()); } finally { setBuscando(false); }
  };

  return (
    <View style={{ gap: 32 }}>
      <Titulo>Perfil</Titulo>
      <View style={s.cab}>
        <Iniciais nome={a.nome} tamanho={60} />
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={s.nome}>{a.nome.split(' ').map((p) => (p.length > 2 ? p.charAt(0) + p.slice(1).toLowerCase() : p.toLowerCase())).join(' ')}</Text>
          <Text style={s.curso}>{a.curso}</Text>
          <Rotulo>{[a.campus, frase(a.status), a.entrada && `Entrada ${a.entrada}`].filter(Boolean).join(' · ')}</Rotulo>
          <Rotulo>Matrícula {a.matricula}</Rotulo>
        </View>
      </View>

      <View style={{ gap: 20 }}>
        <View style={{ gap: 8 }}>
          <View style={s.integ}>
            <Text style={s.integT}>{integ}% integralizado</Text>
            <Rotulo>{a.chPendente} h pendentes</Rotulo>
          </View>
          <View style={s.trilho}><BarraAnimada pct={integ} cor={colors.primary} style={s.preenchido} /></View>
        </View>
        <View style={{ flexDirection: 'row', gap: 32 }}>
          <Numero rotulo="MC" valor={media(a.mc)} tamanho={32} />
          <Numero rotulo="IRA" valor={media(a.ira)} tamanho={32} />
        </View>
      </View>

      <Documentos />

      <Secao titulo="Aplicativo">
        <Grupo>
          <Linha onPress={alternar} rotuloA11y="Tema escuro">
            <IconeLua color={colors.muted} />
            <Text style={s.item}>Tema escuro</Text>
            <Switch value={escuro} onValueChange={alternar} importantForAccessibility="no-hide-descendants"
              trackColor={{ true: colors.primary, false: colors.line }} thumbColor="#fff" ios_backgroundColor={colors.line} />
          </Linha>
          <Linha onPress={procurar} rotuloA11y={`Versão ${VERSAO_APP}. Procurar atualização`} disabled={buscando}>
            <IconeAtualizar color={colors.muted} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.item}>Versão {VERSAO_APP}</Text>
              <Rotulo>{busca ? MSG[busca] : 'Procurar atualização'}</Rotulo>
            </View>
            {buscando && <ActivityIndicator color={colors.primaryInk} />}
          </Linha>
          <Linha onPress={novidades} rotuloA11y={`Novidades da versão ${VERSAO_APP}`} disabled={abrindoNotas}>
            <IconeCheck color={colors.muted} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.item}>Novidades desta versão</Text>
              <Rotulo>{semNotas ? 'Não deu para carregar agora. Confira a internet.' : 'O que mudou na última atualização'}</Rotulo>
            </View>
            {abrindoNotas && <ActivityIndicator color={colors.primaryInk} />}
          </Linha>
          <Linha onPress={aoSair} rotuloA11y="Sair da conta">
            <IconeSair color={colors.danger} />
            <Text style={[s.item, { color: colors.danger }]}>Sair da conta</Text>
          </Linha>
        </Grupo>
      </Secao>
    </View>
  );
}

const s = themed(() => ({
  cab: { flexDirection: 'row', alignItems: 'flex-start', gap: 16 },
  nome: { fontFamily: fonts.bold, fontSize: 20, color: colors.ink },
  curso: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 21, color: colors.ink },
  integ: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  integT: { fontFamily: fonts.semi, fontSize: 15, color: colors.ink },
  trilho: { height: 6, borderRadius: 3, backgroundColor: colors.line, overflow: 'hidden' },
  preenchido: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 3 },
  item: { flex: 1, fontFamily: fonts.medium, fontSize: 15, color: colors.ink },
}));
