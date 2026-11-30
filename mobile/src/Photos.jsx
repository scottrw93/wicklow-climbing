import React, { useState } from 'react';
import { Image as NativeImage, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { bundledPhotos, guideLink } from './catalogue';
import { colors, ui } from './theme';

function Overlay({ topo, width, height }) {
  const points = topo?.points;
  if (!points?.length) return null;
  const scaled = points.map(([x, y]) => [x * width, y * height]);
  const line = scaled.map(point => point.join(',')).join(' ');
  const unit = width / 300;
  const dash = topo.draft ? [7 * unit, 5 * unit] : undefined;
  return (
    <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox={`0 0 ${width} ${height}`}>
      <Polyline points={line} fill="none" stroke="#182523" strokeWidth={6 * unit} strokeLinecap="round"
        strokeLinejoin="round" strokeDasharray={dash} />
      <Polyline points={line} fill="none" stroke="#ffdc73" strokeWidth={3 * unit} strokeLinecap="round"
        strokeLinejoin="round" strokeDasharray={dash} />
      {[scaled[0], scaled.at(-1)].map(([x, y], index) => (
        <Circle key={index} cx={x} cy={y} r={4 * unit} fill="#ffdc73" stroke="#182523" strokeWidth={2 * unit} />
      ))}
    </Svg>
  );
}

export function GuidePhoto({ photo, online, onOpen }) {
  const fallback = bundledPhotos[photo.src];
  const uri = guideLink(photo.src);
  const preferRemote = uri && (online || !fallback);
  const [useLocal, setUseLocal] = useState(!preferRemote);
  const [failed, setFailed] = useState(false);
  const [size, setSize] = useState(() => fallback && NativeImage.resolveAssetSource(fallback));
  const source = useLocal ? fallback : { uri };
  const aspectRatio = size ? size.width / size.height : 1;
  const Frame = onOpen ? Pressable : View;
  const frameAction = onOpen && {
    onPress: onOpen,
    accessibilityRole: 'button',
    accessibilityLabel: photo.alt ? `Expand image: ${photo.alt}` : 'Expand image',
  };

  return (
    <View style={{ gap: 7 }}>
      {source && !failed ? (
        <Frame {...frameAction} style={{ width: '100%', aspectRatio, backgroundColor: colors.pale, borderRadius: 9, overflow: 'hidden' }}>
          <Image source={source} style={StyleSheet.absoluteFill} contentFit="contain" accessibilityLabel={onOpen ? undefined : photo.alt}
            onLoad={({ source }) => { if (source.width > 0 && source.height > 0) setSize(source); }}
            onError={() => { if (!useLocal && fallback) setUseLocal(true); else setFailed(true); }} />
          {size && <Overlay topo={photo.topo} width={size.width} height={size.height} />}
        </Frame>
      ) : <Text style={ui.muted}>Photo unavailable.</Text>}
      {photo.caption && !onOpen && <Text style={ui.muted}>{photo.caption}</Text>}
    </View>
  );
}
