import { StyleSheet } from 'react-native';

export const colors = {
  background: '#f9f8f2',
  surface: '#fffdf5',
  green: '#234839',
  pale: '#e7eddf',
  ink: '#1c3229',
  muted: '#4d6055',
  line: '#d9dfd4',
  accent: '#82472f',
};

export const ui = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  content: { padding: 20, paddingBottom: 40, gap: 14, width: '100%', maxWidth: 680, alignSelf: 'center' },
  title: { fontSize: 34, fontWeight: '800', color: colors.ink, letterSpacing: -0.8 },
  climbHeading: { gap: 3 },
  climbName: { flexShrink: 1, fontSize: 30 },
  section: { fontSize: 21, fontWeight: '750', color: colors.ink, marginTop: 7 },
  body: { fontSize: 16, lineHeight: 24, color: colors.ink },
  muted: { fontSize: 15, lineHeight: 21, color: colors.muted },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  between: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, minHeight: 60, borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardTitle: { fontSize: 17, fontWeight: '700', color: colors.ink },
  button: { minHeight: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 10, paddingHorizontal: 13,
    paddingVertical: 8, backgroundColor: colors.pale },
  buttonSelected: { backgroundColor: colors.green },
  buttonText: { fontSize: 15, fontWeight: '700', color: colors.green },
  buttonSelectedText: { color: colors.surface },
  pressed: { opacity: 0.74 },
  link: { color: colors.green, textDecorationLine: 'underline' },
  badge: { backgroundColor: colors.pale, color: colors.green, fontWeight: '800', paddingHorizontal: 8,
    paddingVertical: 4, borderRadius: 7, overflow: 'hidden' },
  search: { borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, borderRadius: 10,
    paddingVertical: 11, paddingHorizontal: 12, fontSize: 16, color: colors.ink, minHeight: 46 },
});
