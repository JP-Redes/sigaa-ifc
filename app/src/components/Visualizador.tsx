import React from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Visual } from '../data/arquivos';
import { fonts } from '../theme';

function Video({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p) => { p.play(); });
  return <VideoView player={player} style={s.media} nativeControls />;
}

/** Visualizador dentro do app para imagens e vídeos baixados. */
export function Visualizador({ item, onFechar, onSalvar }: { item: Visual | null; onFechar: () => void; onSalvar: () => void }) {
  return (
    <Modal visible={!!item} animationType="fade" onRequestClose={onFechar} statusBarTranslucent>
      <View style={s.fundo}>
        {item?.tipo === 'imagem' && <Image source={{ uri: item.uri }} style={s.media} resizeMode="contain" accessibilityLabel={item.titulo} />}
        {item?.tipo === 'video' && <Video uri={item.uri} />}
        <View style={s.barra}>
          <Text style={s.titulo} numberOfLines={1}>{item?.titulo}</Text>
          <Pressable onPress={onSalvar} style={s.btn} accessibilityRole="button"><Text style={s.btnT}>Salvar</Text></Pressable>
          <Pressable onPress={onFechar} style={s.btn} accessibilityRole="button"><Text style={s.btnT}>Fechar</Text></Pressable>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  fundo: { flex: 1, backgroundColor: '#000', justifyContent: 'center' },
  media: { width: '100%', height: '80%' },
  barra: { position: 'absolute', top: 48, left: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 10 },
  titulo: { flex: 1, fontFamily: fonts.semi, color: '#fff', fontSize: 14 },
  btn: { minHeight: 44, minWidth: 64, paddingHorizontal: 14, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  btnT: { fontFamily: fonts.bold, color: '#fff', fontSize: 14 },
});
