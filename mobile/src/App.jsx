import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Alert, Linking, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { HeaderBackButton } from '@react-navigation/elements';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { WebView } from 'react-native-webview';
import { climbNumber, coordinatesLink, guideNotes, hasCoordinates, rockForClimb, rockMapPosition } from '../generated/climbMarkers.js';
import { galleryPhotos, sharedTopoLines } from '../generated/topoGeometry.js';
import { bundledGuide, bundledPhotos, downloadGuide, entryScreen, findEntry, guideLink } from './catalogue';
import { colors, ui } from './theme';
import { GuidePhoto } from './Photos';
import { GalleryGrid, GalleryViewer } from './Gallery';
import { mapDocument } from './mapDocument';

const Catalogue = createContext({ guide: bundledGuide, online: false });
const Stack = createNativeStackNavigator();
const disciplines = ['All', 'Boulder', 'Sport', 'Trad'];
const climbAnimation = Platform.OS === 'ios' ? 'simple_push' : 'slide_from_right';
const plural = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;
const navigationTheme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, primary: colors.green, background: colors.background, card: colors.surface,
    text: colors.ink, border: colors.line },
};

function Button({ label, onPress, selected, disabled = false }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected, disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [ui.button, selected && ui.buttonSelected, (pressed || disabled) && ui.pressed]}>
    <Text style={[ui.buttonText, selected && ui.buttonSelectedText]}>{label}</Text>
  </Pressable>;
}

function Card({ label, meta, grade, onPress }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [ui.card, pressed && ui.pressed]}>
    {grade && <Text style={ui.badge}>{grade}</Text>}
    <View style={{ flex: 1 }}><Text style={ui.cardTitle}>{label}</Text>{meta && <Text style={ui.muted}>{meta}</Text>}</View>
    <Text accessible={false} style={ui.muted}>›</Text>
  </Pressable>;
}

function SwipeScroll({ children, onSwipe }) {
  const pan = usePanGesture({
    activeOffsetX: [-13, 13],
    failOffsetY: [-14, 14],
    maxPointers: 1,
    onDeactivate: ({ translationX, translationY, canceled }) => {
      const horizontal = Math.abs(translationX);
      if (canceled || horizontal < 40 || horizontal < Math.abs(translationY) * 1.5) return;
      onSwipe(translationX > 0 ? 'right' : 'left');
    },
  });
  return <GestureDetector gesture={pan}>{children}</GestureDetector>;
}

function Page({ children, onSwipe }) {
  const scroll = <ScrollView keyboardShouldPersistTaps="handled" directionalLockEnabled={Boolean(onSwipe)}
    contentContainerStyle={ui.content}>{children}</ScrollView>;
  return <SafeAreaView edges={['left', 'right', 'bottom']} style={ui.screen}>
    {onSwipe ? <SwipeScroll onSwipe={onSwipe}>{scroll}</SwipeScroll> : scroll}
  </SafeAreaView>;
}

function Section({ title, children }) {
  return <View style={{ gap: 8 }}>
    {title && <Text accessibilityRole="header" style={ui.section}>{title}</Text>}
    {children}
  </View>;
}

function openExternal(url) {
  if (url) Linking.openURL(url).catch(() => Alert.alert('Could not open this link'));
}

function backToSector(navigation, { cragId, sectorId } = {}) {
  const { index, routes } = navigation.getState();
  const sectorIndex = routes.findLastIndex((screen, i) => i < index && screen.name === 'Sector'
    && screen.params?.cragId === cragId && screen.params?.sectorId === sectorId);

  if (sectorIndex >= 0) navigation.pop(index - sectorIndex);
  else navigation.replace('Sector', { cragId, sectorId });
}

function Details({ title = 'Guide information', items, navigation }) {
  if (!items?.length) return null;
  return <Section title={title}>
    {items.map((item, index) => {
      const localPhoto = bundledPhotos[item.url];
      const url = guideLink(item.url);
      return <View key={index} style={{ gap: 4 }}>
        <Text style={ui.cardTitle}>{item.label}</Text>
        {item.text ? <Text style={item.prominent ? ui.body : ui.muted}>{item.text}</Text> : null}
        {(localPhoto || url) && <Pressable accessibilityRole="link" onPress={() =>
          localPhoto ? navigation.push('Photo', { photo: { src: item.url, alt: item.label } }) : openExternal(url)}>
          <Text style={[ui.body, ui.link]}>{localPhoto ? 'View photo' : item.linkText ?? 'Open link'}</Text>
        </Pressable>}
      </View>;
    })}
  </Section>;
}

const isTopo = photo => photo.isTopo || Boolean(photo.topo?.points?.length);

function PhotoSection({ title, items, navigation, sectorCragId, routeNumber, sharedLines, expandOnTap = false }) {
  const { online } = useContext(Catalogue);
  if (!items.length) return null;
  return <Section title={title}>
    {items.map(photo => {
      const relatedLines = sharedLines?.get(photo.src);
      const open = () => navigation.push('Photo', { photo, routeNumber, relatedLines, sectorCragId });
      return <View key={photo.src} style={{ gap: 7, marginBottom: expandOnTap ? 0 : 8 }}>
        {(isTopo(photo) || relatedLines?.length > 0) && !expandOnTap && <View style={ui.row}>
          <Button label="Expand topo" onPress={open} />
        </View>}
        <GuidePhoto onRoute={sectorCragId ? ({ sectorId, climbId }) =>
          navigation.push('Climb', { cragId: sectorCragId, sectorId, climbId }) : undefined}
          photo={photo} online={online} onOpen={expandOnTap ? open : undefined}
          routeNumber={routeNumber} relatedLines={relatedLines} />
      </View>;
    })}
  </Section>;
}

function Home({ navigation }) {
  const { guide } = useContext(Catalogue);
  const [search, setSearch] = useState('');
  const [discipline, setDiscipline] = useState('All');
  const query = search.trim().toLowerCase();
  const filtered = Boolean(query || discipline !== 'All');
  const results = useMemo(() => guide.crags.flatMap(crag => crag.sectors.flatMap(sector =>
    sector.climbs.filter(climb => (discipline === 'All' || climb.type === discipline)
      && [crag.name, sector.name, climb.name, climb.grade, climb.feature].some(value => value?.toLowerCase().includes(query)))
      .map(climb => ({ crag, sector, climb })))), [guide, query, discipline]);

  return <Page>
    <Text accessibilityRole="header" style={ui.title}>Explore Wicklow</Text>
    <View style={ui.between}>
      <Text style={ui.muted}>County Wicklow, Ireland</Text>
      <Button label="Open map" onPress={() => navigation.navigate('Map')} />
    </View>
    <TextInput style={ui.search} accessibilityLabel="Search the guide" placeholder="Search crags, sectors or climbs"
      placeholderTextColor={colors.muted} value={search} onChangeText={setSearch} autoCapitalize="none" returnKeyType="search" />
    <View style={ui.row}>{disciplines.map(label => <Button key={label} label={label}
      selected={discipline === label} onPress={() => setDiscipline(label)} />)}</View>
    <Section title={filtered ? plural(results.length, 'climb') : 'Crags'}>
      {filtered ? results.map(({ crag, sector, climb }) =>
        <Card key={`${crag.id}/${sector.id}/${climb.id}`} label={climb.name} grade={climb.grade} meta={`${crag.name} · ${sector.name}`}
          onPress={() => navigation.push('Climb', { cragId: crag.id, sectorId: sector.id, climbId: climb.id })} />)
        : guide.crags.map(crag => <Card key={crag.id} label={crag.name} meta={plural(crag.sectors.length, 'sector')}
          onPress={() => navigation.push('Crag', { cragId: crag.id })} />)}
      {filtered && !results.length && <Text style={ui.muted}>No climbs match your search.</Text>}
    </Section>
    {guide.isDemo && <Text style={ui.muted}>The guide includes sample climbs and locations.</Text>}
  </Page>;
}

function Entry({ navigation, route }) {
  const { guide, online } = useContext(Catalogue);
  const { crag, sector, rock, climb } = findEntry(guide, route.params ?? {});
  const sharedLines = useMemo(() => sharedTopoLines(crag, climb), [crag, climb]);
  const entry = { Crag: crag, Sector: sector, Boulder: rock, Climb: climb }[route.name];
  if (!entry) return <Page><Text style={ui.body}>This entry is unavailable.</Text></Page>;
  const ids = { cragId: crag.id, ...(sector && { sectorId: sector.id }) };
  const mappedRock = climb ? rockForClimb(climb, sector) : rock;
  const climbs = rock ? sector.climbs.filter(item => rockForClimb(item, sector) === rock) : sector?.climbs;
  const activeIndex = climb ? climbs.indexOf(climb) : -1;
  const previous = climbs?.[activeIndex - 1];
  const next = climbs?.[activeIndex + 1];
  const where = coordinatesLink(entry);
  const canShowOnMap = hasCoordinates(entry) || entry.outline || rockMapPosition(mappedRock);
  const mapActions = (canShowOnMap || where) && <View style={ui.row}>
    {canShowOnMap && <Button label="Show on map" onPress={() => navigation.push('Map', { ids: route.params })} />}
    {where && <Button label="Open in Google Maps" onPress={() => openExternal(where)} />}
  </View>;
  const photos = entry.photos ?? [];
  const isEntryTopoPhoto = photo => isTopo(photo) || sharedLines.has(photo.src);
  const topos = photos.filter(isEntryTopoPhoto);
  const primaryTopo = topos.find(photo => photo.topo?.points?.length) ?? topos[0];

  function openClimb(item, replaceAnimation) {
    const params = { ...ids, climbId: item.id };
    if (replaceAnimation) navigation.replace('Climb', { ...params, replaceAnimation });
    else navigation.push('Climb', params);
  }

  function swipeClimbs(direction) {
    if (direction === 'left') {
      if (next) openClimb(next, 'push');
    } else if (previous) openClimb(previous, 'pop');
    else backToSector(navigation, ids);
  }

  return <Page onSwipe={climb ? swipeClimbs : undefined}>
    {climb ? <View style={ui.climbHeading}>
      <View style={ui.row}>
        <Text accessibilityRole="header" style={[ui.title, ui.climbName]}>{climb.name}</Text>
        <Text style={ui.badge}>{climb.grade}</Text>
      </View>
      <Text style={ui.muted}>{crag.name} · {sector.name}</Text>
    </View> : <Text accessibilityRole="header" style={ui.title}>{entry.name}</Text>}
    {!climb && sector && <Text style={ui.muted}>{rock ? `${crag.name} · ${sector.name}` : crag.name}</Text>}
    {entry === sector && <PhotoSection sectorCragId={crag.id} items={topos} navigation={navigation} sharedLines={sharedLines} expandOnTap />}
    {!climb && entry.description ? <Text style={ui.body}>{entry.description}</Text> : null}
    {rock?.locationNote && <Text style={ui.muted}>{rock.locationNote}</Text>}
    {!climb && mapActions}
    {climb && <>
      {primaryTopo && <PhotoSection items={[primaryTopo]} navigation={navigation} routeNumber={climb.topoNumber}
        sharedLines={sharedLines} expandOnTap />}
      <Details title="Route information" navigation={navigation} items={[
        ...(climb.lengthMetres ? [{ label: 'Length', text: `${climb.lengthMetres} m` }] : []),
        ...[
          { label: 'Start', text: climb.start, prominent: true },
          { label: 'Line', text: climb.line, prominent: true },
          { label: 'Description', text: climb.description },
        ].filter(item => item.text),
        ...(entry.details ?? []),
      ]} />
      {mappedRock ? <Card label={mappedRock.name} meta="View boulder" onPress={() => navigation.push('Boulder', { ...ids, rockId: mappedRock.id })} /> : null}
      {mapActions}
      {climb.locationNote ? <Text style={ui.muted}>{climb.locationNote}</Text> : null}
      <PhotoSection title="More route images" items={topos.filter(photo => photo !== primaryTopo)}
        navigation={navigation} routeNumber={climb.topoNumber} sharedLines={sharedLines} expandOnTap />
    </>}
    {!sector && <Section title="Sectors">
      {crag.sectors.map(group => <Card key={group.id} label={group.name} meta={plural(group.climbs.length, 'climb')}
        onPress={() => navigation.push('Sector', { ...ids, sectorId: group.id })} />)}
      {!crag.sectors.length && <Text style={ui.muted}>No sectors listed yet.</Text>}
    </Section>}
    {sector && !climb && <Section title="Climbs">
      {climbs.map(item => {
        const number = item.topoNumber ?? (hasCoordinates(item) ? climbNumber(item, sector) : null);
        return <Card key={item.id} label={number ? `${number}. ${item.name}` : item.name} grade={item.grade} meta={item.type}
          onPress={() => openClimb(item)} />;
      })}
      {!climbs.length && <Text style={ui.muted}>No climbs listed here yet.</Text>}
    </Section>}
    <GalleryGrid photos={galleryPhotos(entry, sharedLines)} name={entry.name} online={online} navigation={navigation} />
    {!climb && <Details items={guideNotes(entry, crag)} navigation={navigation} />}
    {!climb && entry !== sector && <PhotoSection title="Topo" items={topos} navigation={navigation} sharedLines={sharedLines} />}
  </Page>;
}

function MapScreen({ navigation, route }) {
  const { guide } = useContext(Catalogue);
  const [reload, setReload] = useState(0);
  const focus = useMemo(() => {
    const { crag, sector, rock, climb } = findEntry(guide, route.params?.ids ?? {});
    const entry = climb ?? rock ?? sector ?? crag;
    const firstCorner = entry?.outline?.coordinates?.[0]?.[0];
    const mappedRock = climb ? rockForClimb(climb, sector) : rock;
    const position = hasCoordinates(entry) ? [entry.longitude, entry.latitude] : rockMapPosition(mappedRock) ?? firstCorner;
    if (entry === crag && hasCoordinates(crag?.parking)) {
      const bounds = [crag.parking, crag, ...crag.sectors].filter(hasCoordinates).map(item => [item.longitude, item.latitude]);
      return { bounds, cragId: crag.id };
    }
    return position ? { position, cragId: crag?.id, zoom: climb || rock ? 18 : sector ? 16 : 14 } : null;
  }, [guide, route.params]);
  const source = useMemo(() => ({ html: mapDocument(guide, focus) }), [guide, focus]);

  function select(event) {
    try {
      const { type, ids } = JSON.parse(event.nativeEvent.data);
      if (type === 'parking') {
        const url = coordinatesLink(guide.crags.find(area => area.id === ids?.cragId)?.parking);
        if (url) openExternal(url);
        return;
      }
      if (type !== 'entry' || !ids || typeof ids.cragId !== 'string') return;
      const screen = entryScreen(ids);
      const entry = findEntry(guide, ids);
      if (!entry[{ Crag: 'crag', Sector: 'sector', Boulder: 'rock', Climb: 'climb' }[screen]]) return;
      navigation.push(screen, ids);
    } catch {
      // Ignore messages that do not identify a catalogue entry.
    }
  }

  return <SafeAreaView edges={['left', 'right', 'bottom']} style={ui.screen}>
    <WebView key={reload} source={source} originWhitelist={['*']} onMessage={select} setSupportMultipleWindows={false}
      applicationNameForUserAgent="WicklowClimbing/0.1"
      onShouldStartLoadWithRequest={({ url, isTopFrame }) => {
        if (url === 'about:blank' || isTopFrame === false) return true;
        if (url === 'https://www.openstreetmap.org/copyright') openExternal(url);
        return false;
      }}
      renderError={() => <View style={ui.content}>
        <Text style={ui.body}>The map couldn’t open.</Text>
        <Button label="Try again" onPress={() => setReload(reload + 1)} />
      </View>}
      style={{ flex: 1, backgroundColor: colors.pale }} />
  </SafeAreaView>;
}

function FullPhoto({ route, navigation }) {
  const { online } = useContext(Catalogue);
  const [width, setWidth] = useState(0);
  const [zoom, setZoom] = useState(1);
  return <SafeAreaView edges={['left', 'right', 'bottom']} style={ui.screen}>
    <View style={[ui.row, { padding: 10 }]}>
      <Button label="Zoom out" disabled={zoom === 1} onPress={() => setZoom(zoom - 0.5)} />
      <Button label="Fit width" disabled={zoom === 1} onPress={() => setZoom(1)} />
      <Button label="Zoom in" disabled={zoom >= 4} onPress={() => setZoom(zoom + 0.5)} />
    </View>
    <View style={{ flex: 1 }} onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
      {width > 0 && <ScrollView horizontal scrollEnabled={zoom > 1} nestedScrollEnabled bounces={false}>
        <ScrollView style={{ width: width * zoom }} nestedScrollEnabled>
          <GuidePhoto onRoute={route.params.sectorCragId ? ({ sectorId, climbId }) =>
            navigation.replace('Climb', { cragId: route.params.sectorCragId, sectorId, climbId }) : undefined}
            photo={route.params.photo} online={online} routeNumber={route.params.routeNumber}
            relatedLines={route.params.relatedLines} />
        </ScrollView>
      </ScrollView>}
    </View>
  </SafeAreaView>;
}

export default function App() {
  const [data, setData] = useState({ guide: bundledGuide, online: false });
  useEffect(() => {
    const controller = new AbortController();
    downloadGuide(controller.signal).then(guide => {
      if (guide && !controller.signal.aborted) setData({ guide, online: true });
    }).catch(() => {});
    return () => controller.abort();
  }, []);

  return <GestureHandlerRootView style={{ flex: 1 }}>
    <SafeAreaProvider>
      <Catalogue.Provider value={data}>
        <StatusBar style="dark" />
        <NavigationContainer theme={navigationTheme}>
          <Stack.Navigator screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
            <Stack.Screen name="Guide" component={Home} options={{ title: 'Wicklow Climbing' }} />
            <Stack.Screen name="Crag" component={Entry} />
            <Stack.Screen name="Sector" component={Entry} options={{ animationTypeForReplace: 'pop' }} />
            <Stack.Screen name="Boulder" component={Entry} />
            <Stack.Screen name="Climb" component={Entry} options={({ route, navigation }) => ({
              title: '',
              headerBackVisible: false,
              headerLeft: ({ tintColor }) => <HeaderBackButton displayMode="minimal" tintColor={tintColor}
                accessibilityLabel="Back to sector" onPress={() => backToSector(navigation, route.params)} />,
              gestureEnabled: false,
              animation: climbAnimation,
              animationTypeForReplace: route.params?.replaceAnimation ?? 'push',
            })} />
            <Stack.Screen name="Map" component={MapScreen} options={{ title: 'Wicklow map' }} />
            <Stack.Screen name="Gallery" component={GalleryViewer} options={({ route }) => ({
              title: route.params.name, headerStyle: { backgroundColor: '#101714' }, headerTintColor: 'white',
              headerBackButtonDisplayMode: 'minimal', gestureEnabled: false,
            })} />
            <Stack.Screen name="Photo" component={FullPhoto} options={({ route }) => ({
              title: isTopo(route.params.photo) || route.params.relatedLines?.length ? 'Topo' : 'Photo',
            })} />
          </Stack.Navigator>
        </NavigationContainer>
      </Catalogue.Provider>
    </SafeAreaProvider>
  </GestureHandlerRootView>;
}
