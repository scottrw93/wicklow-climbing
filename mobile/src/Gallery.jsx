import React, { useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { bundledPhotos, guideLink } from './catalogue';
import { ui } from './theme';

function Picture({ photo, online, crop }) {
  const local = bundledPhotos[photo.src];
  const remote = guideLink(photo.src);
  const [failed, setFailed] = useState(false);
  const useRemote = remote && (online || !local) && !failed;
  if (!useRemote && !local) return <Text style={styles.text}>Photo unavailable</Text>;
  return <Image source={useRemote ? { uri: remote } : local} style={StyleSheet.absoluteFill}
    accessibilityLabel={photo.alt} contentFit={crop ? 'cover' : 'contain'} contentPosition={crop ?? 'center'}
    onError={() => setFailed(true)} />;
}

export function GalleryGrid({ photos, name, online, navigation }) {
  if (!photos.length) return null;
  function tile(index) {
    const photo = photos[index];
    return <Pressable key={photo.src} accessibilityRole="button"
      accessibilityLabel={`Open photo ${index + 1} of ${photos.length}: ${photo.alt}`}
      style={[styles.tile, !index && photos.length > 2 && { flex: 1.5 }]}
      onPress={() => navigation.push('Gallery', { photos, name, index, online })}>
      <Picture photo={photo} online={online} crop={index ? { top: '32%' } : { left: '28%' }} />
      {!index && <Text style={styles.count}>{photos.length} {photos.length === 1 ? 'photo' : 'photos'}</Text>}
      {index === 2 && photos.length > 3 && <Text style={styles.count}>+{photos.length - 3}</Text>}
    </Pressable>;
  }
  return <View style={{ gap: 8 }}>
    <Text accessibilityRole="header" style={ui.section}>Photos</Text>
    <View style={styles.grid}>
      {tile(0)}
      {photos.length > 1 && <View style={{ flex: 1, gap: 5 }}>
        {tile(1)}
        {photos.length > 2 && tile(2)}
      </View>}
    </View>
  </View>;
}

export function GalleryViewer({ route }) {
  const { photos, online, index: initial } = route.params;
  const [index, setIndex] = useState(initial);
  const [width, setWidth] = useState(0);
  const list = useRef(null);
  function step(delta, label, icon) {
    const target = index + delta;
    const disabled = !photos[target];
    return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled}
      style={[styles.step, disabled && { opacity: 0 }]}
      onPress={() => list.current?.scrollToIndex({ index: target })}>
      <Text style={styles.arrow}>{icon}</Text>
    </Pressable>;
  }
  return <SafeAreaView edges={['left', 'right', 'bottom']} style={styles.viewer}>
    <View style={{ flex: 1 }} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      {width > 0 && <FlatList key={width} ref={list} data={photos} horizontal pagingEnabled
        showsHorizontalScrollIndicator={false} keyExtractor={item => item.src} initialScrollIndex={index}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        onMomentumScrollEnd={event => setIndex(Math.max(0, Math.min(photos.length - 1, Math.round(event.nativeEvent.contentOffset.x / width))))}
        renderItem={({ item }) => <View style={{ width, justifyContent: 'center' }}>
          <Picture photo={item} online={online} />
        </View>} />}
    </View>
    <View style={styles.bar}>
      {step(-1, 'Previous photo', '‹')}
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={styles.text}>{photos[index].caption || photos[index].alt}</Text>
        <Text style={styles.position}>{index + 1} / {photos.length}</Text>
      </View>
      {step(1, 'Next photo', '›')}
    </View>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', gap: 5, aspectRatio: 1.52, width: '100%', borderRadius: 15, overflow: 'hidden' },
  tile: { flex: 1, backgroundColor: '#234839', justifyContent: 'center' },
  count: { position: 'absolute', bottom: 10, left: 10, paddingHorizontal: 10, paddingVertical: 5,
    borderRadius: 16, color: 'white', backgroundColor: '#0c211dd9', fontWeight: '600', fontSize: 13 },
  viewer: { flex: 1, backgroundColor: '#101714' },
  bar: { flexDirection: 'row', alignItems: 'center', padding: 18, gap: 10 },
  step: { alignItems: 'center', justifyContent: 'center', width: 44, height: 44, borderRadius: 22, backgroundColor: '#ffffff19' },
  arrow: { fontSize: 30, color: 'white' },
  text: { fontSize: 16, color: 'white', textAlign: 'center' },
  position: { color: '#d7ddce', textAlign: 'center', fontSize: 13 },
});
