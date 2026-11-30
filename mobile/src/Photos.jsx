import React, { useState } from 'react';
import { Image as NativeImage, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Polyline, Text as SvgText } from 'react-native-svg';
import { topoArrowhead, topoNumberPlacement } from '../generated/topoGeometry.js';
import { bundledPhotos, guideLink } from './catalogue';
import { colors, ui } from './theme';

function Overlay({ topo, width, height, routeNumber }) {
  const points = topo?.points;
  if (!points?.length) return null;
  const scaled = points.map(([x, y]) => [x * width, y * height]);
  const unit = width / 300;
  const arrowhead = topoArrowhead(scaled, unit);
  const label = routeNumber == null ? null : topoNumberPlacement(scaled[0], width, height, routeNumber);
  return (
    <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox={`0 0 ${width} ${height}`}>
      {[scaled, arrowhead].map((vertices, index) => {
        if (vertices.length < 2) return null;
        const line = vertices.map(point => point.join(',')).join(' ');
        const dash = index === 0 ? [6 * unit, 3 * unit] : undefined;
        return <React.Fragment key={index}>
          <Polyline points={line} fill="none" stroke="#182523" strokeOpacity={0.7} strokeWidth={3 * unit}
            strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dash} />
          <Polyline points={line} fill="none" stroke="#ff4747" strokeWidth={1.5 * unit}
            strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dash} />
        </React.Fragment>;
      })}
      {label && <>
        <SvgText {...label} textAnchor="middle" fontWeight="700" stroke="#182523" strokeWidth={2 * unit}
          strokeLinejoin="round">{String(routeNumber)}</SvgText>
        <SvgText {...label} textAnchor="middle" fontWeight="700" fill="#fffdf5">{String(routeNumber)}</SvgText>
      </>}
    </Svg>
  );
}

export function GuidePhoto({ photo, online, onOpen, routeNumber }) {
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
          {size && <Overlay topo={photo.topo} width={size.width} height={size.height} routeNumber={routeNumber} />}
        </Frame>
      ) : <Text style={ui.muted}>Photo unavailable.</Text>}
      {photo.caption && !onOpen && <Text style={ui.muted}>{photo.caption}</Text>}
    </View>
  );
}
