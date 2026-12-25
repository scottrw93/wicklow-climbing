import React, { useState } from 'react';
import { Image as NativeImage, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Circle, G, Line, Path, Text as SvgText } from 'react-native-svg';
import {
  mutedTopoOpacity, topoLabels, topoStrokes, topoRed, topoHighlight,
  topoHitTest, topoPath, topoFinishes, finishColor, finishOutline,
} from '../generated/topoGeometry.js';
import { bundledPhotos, guideLink } from './catalogue';
import { colors, ui } from './theme';

function TopoOverlay({ lines, width, height }) {
  const unit = width / 300;
  const labels = topoLabels(lines, width, height);
  return (
    <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox={`0 0 ${width} ${height}`}>
      {lines.map(({ points, muted, selected }, index) => {
        const path = topoPath(points, width, height);
        if (!path) return null;
        return <G key={index} opacity={muted ? mutedTopoOpacity : 1}>
          {topoStrokes(unit, selected).map(({ color, width, dash }, i) =>
            <Path key={i} d={path} fill="none" stroke={color} strokeWidth={width}
              strokeLinejoin="round" strokeDasharray={dash} />)}
        </G>;
      })}
      {topoFinishes(lines, width, height).map(({ x, y, radius, muted }, i) =>
        <Circle key={i} cx={x} cy={y} r={radius} fill={finishColor} stroke={finishOutline}
          strokeWidth={unit} opacity={muted ? mutedTopoOpacity : 1} />)}
      {labels.map(({ x, y, startX, startY, muted }, i) =>
        <Line key={i} x1={startX} y1={startY} x2={x} y2={y} stroke="#fff" strokeWidth={1.4 * unit}
          opacity={muted ? mutedTopoOpacity : 1} />)}
      {labels.map(({ x, y, radius, fontSize, routeNumber, muted, selected }, i) =>
        <G key={i} opacity={muted ? mutedTopoOpacity : 1}>
          <Circle cx={x} cy={y} r={radius} fill={topoRed} stroke={selected ? topoHighlight : '#fff'}
            strokeWidth={(selected ? 2.7 : 1.1) * unit} />
          <SvgText x={x} y={y + fontSize * 0.35} fontSize={fontSize} textAnchor="middle" fontWeight="700"
            fill="#fff">{String(routeNumber)}</SvgText>
        </G>)}
    </Svg>
  );
}

export function GuidePhoto({ photo, online, onOpen, onRoute, routeNumber, relatedLines = [] }) {
  const fallback = bundledPhotos[photo.src];
  const uri = guideLink(photo.src);
  const preferRemote = uri && (online || !fallback);
  const [useLocal, setUseLocal] = useState(!preferRemote);
  const [failed, setFailed] = useState(false);
  const [size, setSize] = useState(() => fallback && NativeImage.resolveAssetSource(fallback));
  const source = useLocal ? fallback : { uri };
  const aspectRatio = size ? size.width / size.height : 1;
  const points = photo.topo?.points;
  const lines = [...relatedLines, ...(points?.length ? [{ points, routeNumber, selected: true }] : [])];
  const [frameWidth, setFrameWidth] = useState(0);
  const Frame = onOpen || onRoute ? Pressable : View;
  const frameAction = (onOpen || onRoute) && {
    onLayout: event => setFrameWidth(event.nativeEvent.layout.width),
    onPress({ nativeEvent: { locationX, locationY } }) {
      const line = onRoute && frameWidth && topoHitTest(relatedLines, frameWidth, frameWidth / aspectRatio)(locationX, locationY, 16);
      if (line) onRoute(line);
      else onOpen?.();
    },
    accessibilityRole: 'button',
    accessibilityLabel: photo.alt ? `Expand image: ${photo.alt}` : 'Expand image',
  };

  return (
    <View style={{ gap: 7 }}>
      {source && !failed ? (
        <Frame {...frameAction} style={{ width: '100%', aspectRatio, backgroundColor: colors.pale, borderRadius: 9, overflow: 'hidden' }}>
          <Image pointerEvents="none" source={source} style={StyleSheet.absoluteFill} contentFit="contain" accessibilityLabel={onOpen ? undefined : photo.alt}
            onLoad={({ source }) => { if (source.width > 0 && source.height > 0) setSize(source); }}
            onError={() => { if (!useLocal && fallback) setUseLocal(true); else setFailed(true); }} />
          {size && lines.length > 0 && <TopoOverlay lines={lines} width={size.width} height={size.height} />}
        </Frame>
      ) : <Text style={ui.muted}>Photo unavailable.</Text>}
    </View>
  );
}
