import { Text, View } from 'react-native';
import { AvisoMural, StatusSigaa } from '../data/types';
import { colors, fonts, RAIO, themed } from '../theme';
import { Entrada, cascata } from './anim';
import { IconeAlerta } from './Icons';

/** "2026-12-24T17:30:00.000Z" -> "24/12, 14h30" (hora do aparelho). */
export function quando(iso?: string) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0'), mm = String(d.getMonth() + 1).padStart(2, '0');
  const min = d.getMinutes() ? String(d.getMinutes()).padStart(2, '0') : '';
  return `${dd}/${mm}, ${d.getHours()}h${min}`;
}

/** Há algo para mostrar no mural? */
export const temMural = (st: StatusSigaa | null) => !!st && (st.sigaa === 'fora' || st.avisos.length > 0);

/**
 * Mural de avisos: o SIGAA fora do ar (detectado pela API) e os avisos de manutenção escritos à mão.
 * `logado`: o texto fala dos dados salvos; fora dele, do login.
 */
export function Mural({ status, logado }: { status: StatusSigaa | null; logado: boolean }) {
  if (!status || !temMural(status)) return null;
  const fora = status.sigaa === 'fora';
  // com aviso ativo, o aviso explica a queda; o cartão genérico só aparece sem ele
  const avisoAtivo = status.avisos.some((a) => a.ativo);
  const consequencia = logado
    ? 'Você está vendo os últimos dados salvos no celular. O app atualiza sozinho quando o SIGAA voltar.'
    : 'Não dá para entrar no app enquanto isso. O login volta sozinho quando o SIGAA estiver no ar.';
  return (
    <View style={{ gap: 10 }} accessibilityRole="summary">
      {fora && !avisoAtivo && (
        <Entrada>
          <Cartao selo="SIGAA fora do ar" detalhe={status.desde ? `desde ${quando(status.desde)}` : undefined}
            titulo="O SIGAA não está respondendo" texto={`O sistema da instituição está fora do ar ou em manutenção. ${consequencia}`} />
        </Entrada>
      )}
      {status.avisos.map((a, i) => (
        <Entrada key={i} atraso={cascata(i)}>
          <CartaoAviso aviso={a} fora={fora} desde={status.desde} consequencia={a.ativo && (fora || a.bloqueiaLogin) ? consequencia : undefined} />
        </Entrada>
      ))}
    </View>
  );
}

function CartaoAviso({ aviso, fora, desde, consequencia }: { aviso: AvisoMural; fora: boolean; desde?: string; consequencia?: string }) {
  const selo = aviso.ativo ? (fora ? 'SIGAA fora do ar' : 'Manutenção em andamento') : 'Manutenção programada';
  const detalhe = aviso.ativo
    ? (fora && desde ? `desde ${quando(desde)}` : aviso.inicio ? `desde ${quando(aviso.inicio)}` : undefined)
    : aviso.inicio ? `a partir de ${quando(aviso.inicio)}` : undefined;
  return (
    <Cartao selo={selo} detalhe={detalhe} titulo={aviso.titulo} texto={aviso.texto} previsao={aviso.previsao} rodape={consequencia} programado={!aviso.ativo} />
  );
}

function Cartao({ selo, detalhe, titulo, texto, previsao, rodape, programado }: {
  selo: string; detalhe?: string; titulo: string; texto: string; previsao?: string; rodape?: string; programado?: boolean;
}) {
  const cor = programado ? colors.primaryInk : colors.amber;
  return (
    <View style={s.cartao} accessibilityLiveRegion="polite">
      <View style={s.cab}>
        <IconeAlerta color={cor} size={18} />
        <Text style={[s.selo, { color: cor }]}>{selo}</Text>
        {!!detalhe && <Text style={s.detalhe} numberOfLines={1}>{detalhe}</Text>}
      </View>
      <Text style={s.titulo} accessibilityRole="header">{titulo}</Text>
      <Text style={s.texto}>{texto}</Text>
      {!!previsao && (
        <View style={s.previsao}>
          <Text style={s.previsaoR}>Previsão de volta</Text>
          <Text style={s.previsaoV}>{previsao}</Text>
        </View>
      )}
      {!!rodape && <Text style={s.rodape}>{rodape}</Text>}
    </View>
  );
}

const s = themed(() => ({
  cartao: { backgroundColor: colors.surface, borderRadius: RAIO, padding: 18, gap: 8 },
  cab: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  selo: { fontFamily: fonts.semi, fontSize: 13 },
  detalhe: { flex: 1, textAlign: 'right', fontFamily: fonts.medium, fontSize: 13, color: colors.muted },
  titulo: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, color: colors.ink, marginTop: 2 },
  texto: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 22, color: colors.muted },
  previsao: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, marginTop: 6, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.line },
  previsaoR: { fontFamily: fonts.medium, fontSize: 14, color: colors.muted },
  previsaoV: { flexShrink: 1, textAlign: 'right', fontFamily: fonts.bold, fontSize: 15, color: colors.ink },
  rodape: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 19, color: colors.muted, marginTop: 4 },
}));
