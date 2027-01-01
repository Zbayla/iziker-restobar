import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { myNotes, noteTable } from '../core/rules.mjs';
import { buzz, stopAlarm, useStore } from '../core/store';
import { C, F } from './theme';

export const WIDE = 720; // on an iPad or a computer the content stays a readable column

export function T({ kind = 'text', color, style, ...p }) {
  return <Text maxFontSizeMultiplier={1.5} {...p} style={[s[kind], color && { color }, style]} />;
}
export const Row = ({ style, ...p }) => <View {...p} style={[s.row, style]} />;
export const Card = ({ style, ...p }) => <View {...p} style={[s.card, style]} />;
export const Icon = ({ name, size = 22, color = C.off }) => <Ionicons name={name} size={size} color={color} />;

export function Btn({ title, icon, tone = 'gold', small, busy, disabled, onPress, style, label }) {
  const ink = { gold: C.black, green: C.black, glass: C.off, danger: C.red }[tone];
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label || title} accessibilityState={{ disabled: !!disabled, busy: !!busy }} disabled={disabled || busy}
      onPress={() => { buzz(); onPress(); }}
      style={({ pressed }) => [s.btn, s['btn_' + tone], small && s.btnSmall, disabled && { opacity: 0.4 }, pressed && { opacity: 0.75, transform: [{ scale: 0.98 }] }, style]}>
      {busy ? <ActivityIndicator color={ink} /> : <>
        {icon ? <Icon name={icon} size={small ? 17 : 19} color={ink} /> : null}
        {title ? <T kind="bold" numberOfLines={1} color={ink} style={{ fontSize: small ? 14 : 16 }}>{title}</T> : null}
      </>}
    </Pressable>
  );
}
export function Chip({ title, on, onPress, dot, strike, disabled }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ selected: !!on, disabled: !!disabled }} disabled={disabled} hitSlop={4}
      onPress={() => { buzz(); onPress(); }} style={({ pressed }) => [s.chip, on && s.chipOn, disabled && { opacity: 0.35 }, pressed && { opacity: 0.7 }]}>
      {dot ? <View style={[s.dot, { backgroundColor: dot }]} /> : null}
      <T kind="mid" color={on ? C.gold : C.fog} style={[{ fontSize: 14 }, strike && { textDecorationLine: 'line-through', color: C.red }]}>{title}</T>
    </Pressable>
  );
}
export const Chips = ({ children }) => (
  <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={s.strip} contentContainerStyle={s.stripIn}>{children}</ScrollView>
);
export const Wrap = ({ children }) => <View style={s.wrap}>{children}</View>;
export const Badge = ({ title, color }) => <View style={[s.badge, { borderColor: color + '66' }]}><T kind="bold" color={color} style={{ fontSize: 12 }}>{title}</T></View>;
export const Round = ({ icon, label, onPress, disabled, gold }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={() => { buzz(); onPress(); }} hitSlop={4}
    style={({ pressed }) => [s.round, gold && { backgroundColor: C.gold, borderColor: C.gold }, disabled && { opacity: 0.3 }, pressed && { opacity: 0.7 }]}>
    <Icon name={icon} size={20} color={gold ? C.black : C.off} />
  </Pressable>
);
export const Stepper = ({ value, min = 1, max = 20, onChange, what }) => (
  <Row style={{ gap: 14 }}>
    <Round icon="remove" label={`Fewer ${what}`} disabled={value <= min} onPress={() => onChange(value - 1)} />
    <T kind="bold" style={{ fontSize: 20, minWidth: 28, textAlign: 'center' }}>{value}</T>
    <Round icon="add" label={`More ${what}`} disabled={value >= max} onPress={() => onChange(value + 1)} />
  </Row>
);
export const Field = ({ label, style, ...p }) => (
  <View style={[{ gap: 6 }, style]}>
    {label ? <T kind="small">{label}</T> : null}
    <TextInput accessibilityLabel={label || p.placeholder} placeholderTextColor={C.smoke} keyboardAppearance="dark" selectionColor={C.gold} maxFontSizeMultiplier={1.5} {...p} style={s.field} />
  </View>
);
export const Toggle = ({ label, text, value, onChange, disabled }) => (
  <Row>
    <View style={{ flex: 1 }}><T kind="bold">{label}</T>{text ? <T kind="small">{text}</T> : null}</View>
    <Switch accessibilityLabel={label} value={value} disabled={disabled} onValueChange={(on) => { buzz(); onChange(on); }} trackColor={{ true: C.on, false: C.graphite }} thumbColor={C.off} activeThumbColor={C.off} ios_backgroundColor={C.graphite} />
  </Row>
);
// A row that opens another screen.
export const Go = ({ icon, title, text, to, count }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={text ? `${title}. ${text}` : title} onPress={() => { buzz(); router.push(to); }} style={({ pressed }) => pressed && { opacity: 0.6 }}>
    <Row style={{ minHeight: 52 }}><Icon name={icon} color={C.gold} /><View style={{ flex: 1 }}><T kind="bold">{title}</T>{text ? <T kind="small">{text}</T> : null}</View>{count ? <Badge title={count} color={C.gold} /> : null}<Icon name="chevron-forward" size={18} color={C.ash} /></Row>
  </Pressable>
);
export function ask(title, text, yes, go, no = 'Keep it') {
  if (Platform.OS === 'web') { if (window.confirm(`${title}\n${text}`)) go(); return; }
  Alert.alert(title, text, [{ text: no, style: 'cancel' }, { text: yes, style: 'destructive', onPress: go }]);
}
// Loads something for a screen and keeps the last answer visible while it refreshes.
export function useLoad(job, deps) {
  const [state, setState] = useState({ data: null, error: '', loading: true });
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    let here = true;
    setState((old) => ({ ...old, loading: true, error: '' }));
    const t = setTimeout(() => job().then(
      (data) => here && setState({ data, error: '', loading: false }), (e) => here && setState((old) => ({ ...old, error: e.message, loading: false }))), turn ? 0 : 250);
    return () => { here = false; clearTimeout(t); };
  }, [...deps, turn]);
  return { ...state, again: () => setTurn((n) => n + 1) };
}
export const Empty = ({ icon, title, text }) => (
  <View style={s.empty}><Icon name={icon} size={34} color={C.smoke} /><T kind="h2" style={{ textAlign: 'center' }}>{title}</T><T kind="small" style={{ textAlign: 'center', maxWidth: 280 }}>{text}</T></View>
);
export const Line = ({ left, right, strong, color }) => (
  <Row style={{ justifyContent: 'space-between' }}>
    <T kind={strong ? 'bold' : 'text'} color={strong ? C.off : C.fog} style={{ flex: 1 }}>{left}</T><T kind={strong ? 'bold' : 'mid'} color={color}>{right}</T>
  </Row>
);

// The iziker switch: the family's mark. On means connected.
export const Mark = ({ on = true, width = 76 }) => (
  <View style={{ width, height: width * 0.52, borderRadius: width, padding: width * 0.07, backgroundColor: on ? C.off : C.graphite, alignItems: on ? 'flex-end' : 'flex-start' }}>
    <View style={{ height: '100%', aspectRatio: 1, borderRadius: width, backgroundColor: C.gold }} />
  </View>
);

const LINK = { live: ['Live', C.on], connecting: ['Connecting…', C.yellow], offline: ['No connection', C.red], demo: ['Sample data', C.gold] };
export const linkText = (link) => LINK[link][0];
export function LinkState() {
  const { link } = useStore();
  return <Row style={{ gap: 6 }}><View style={[s.dot, { backgroundColor: LINK[link][1] }]} /><T kind="small" accessibilityLiveRegion="polite">{LINK[link][0]}</T></Row>;
}

// A main screen: title, connection state, alerts and the person signed in.
export function Page({ title, children, action, refreshControl }) {
  const { top } = useSafeAreaInsets();
  const { data, me } = useStore();
  const unread = me ? myNotes(data, me).filter((n) => !n.read).length : 0;
  return (
    <View style={s.page}>
      <View style={[s.column, { paddingTop: top + 10 }]}>
        <Row style={s.head}>
          <View style={{ flex: 1, gap: 2 }}><T kind="h1" accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 23, lineHeight: 30 }}>{title}</T><LinkState /></View>
          {action}
          <View>
            <Round icon="notifications-outline" label={unread ? `Alerts, ${unread} new` : 'Alerts'} onPress={() => router.push('/alerts')} />
            {unread ? <View pointerEvents="none" style={s.count}><T kind="bold" color={C.black} style={{ fontSize: 11 }}>{unread > 9 ? '9+' : unread}</T></View> : null}
          </View>
          <Round icon="person-outline" label="My account" onPress={() => router.push('/me')} />
        </Row>
      </View>
      <ScrollView refreshControl={refreshControl} contentContainerStyle={[s.column, s.body]} keyboardShouldPersistTaps="handled">{children}</ScrollView>
    </View>
  );
}
// A screen that slides over the main ones.
export function Sheet({ title, sub, children, footer }) {
  const { bottom } = useSafeAreaInsets();
  return (
    <View style={[s.page, { backgroundColor: C.carbon }]}>
      <View style={[s.column, { paddingTop: 18 }]}>
        <Row style={s.head}>
          <View style={{ flex: 1 }}><T kind="h1" accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit>{title}</T>{sub ? <T kind="small">{sub}</T> : null}</View>
          <Round icon="close" label="Close" onPress={goBack} />
        </Row>
      </View>
      <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={[s.column, s.body, { paddingBottom: footer ? 24 : bottom + 32 }]}>{children}</ScrollView>
      {footer ? <View style={[s.footer, { paddingBottom: bottom + 12 }]}><View style={[s.column, { gap: 10 }]}>{footer}</View></View> : null}
      {/* iOS draws a sheet above everything else, so messages need their own place inside it. */}
      {Platform.OS === 'ios' ? <><Toast inSheet /><Alarm /></> : null}
    </View>
  );
}
export const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

// Rings until somebody taps: new orders for the kitchen and bar, ready dishes for the waiter.
export function Alarm() {
  const { alarms, data } = useStore();
  const a = alarms[0];
  if (!a) return null;
  const isNew = a.kind === 'new', table = noteTable(data, a.msg);
  const open = () => {
    stopAlarm();
    if (router.canDismiss()) router.dismissAll();
    router.navigate(isNew ? '/' : table ? `/table/${table.id}` : '/floor');
  };
  return (
    <View style={s.alarm} accessibilityViewIsModal accessibilityRole="alert" accessibilityLiveRegion="assertive">
      <View style={s.alarmCard}>
        <View style={s.alarmIcon}><Icon name={isNew ? 'receipt' : 'notifications'} size={34} color={C.black} /></View>
        <T kind="small" color={C.gold}>{isNew ? 'New order' : 'Ready to pick up'}</T>
        <T kind="h1" style={{ textAlign: 'center' }}>{table ? table.label : 'Restobar'}</T>
        <T style={{ textAlign: 'center' }}>{table ? a.msg.replace(`${table.label}: `, '') : a.msg}</T>
        {alarms.length > 1 ? <T kind="small">+ {alarms.length - 1} more</T> : null}
        <View style={{ alignSelf: 'stretch', gap: 10, marginTop: 8 }}><Btn title={isNew ? 'Open the order' : 'On my way'} onPress={open} /><Btn tone="glass" title="Stop ringing" onPress={stopAlarm} /></View>
      </View>
    </View>
  );
}

export function Toast({ inSheet }) {
  const { toast } = useStore();
  const insets = useSafeAreaInsets();
  const top = inSheet ? 0 : insets.top;
  if (!toast) return null;
  const tint = { bad: C.red, alert: C.gold, good: C.on, info: C.off }[toast.tone];
  return (
    <View pointerEvents="none" style={[s.toast, { top: top + 8 }]} accessibilityRole="alert" accessibilityLiveRegion="assertive">
      <View style={[s.toastIn, { borderColor: tint + '80' }]}><T kind="mid" color={tint} style={{ textAlign: 'center' }}>{toast.text}</T></View>
    </View>
  );
}
export function useNow(every = 20000) {
  const [now, tick] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => tick(Date.now()), every); return () => clearInterval(t); }, [every]);
  return now;
}
// Runs a save once, however often the button is tapped.
export function useBusy() {
  const [busy, setBusy] = useState(false);
  return [busy, async (job) => { if (busy) return false; setBusy(true); try { return await job(); } finally { setBusy(false); } }];
}

const s = StyleSheet.create({
  alarm: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 50, elevation: 50, backgroundColor: 'rgba(0,0,0,0.82)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  alarmCard: { width: '100%', maxWidth: 380, alignItems: 'center', gap: 8, padding: 24, borderRadius: 26, borderWidth: 1, borderColor: C.gold, backgroundColor: C.carbon },
  alarmIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  text: { fontFamily: F.text, fontSize: 16, lineHeight: 22, color: C.off }, mid: { fontFamily: F.mid, fontSize: 16, color: C.off }, bold: { fontFamily: F.bold, fontSize: 16, color: C.off },
  small: { fontFamily: F.text, fontSize: 14, lineHeight: 19, color: C.ash }, h1: { fontFamily: F.head, fontSize: 28, lineHeight: 34, color: C.off }, h2: { fontFamily: F.head, fontSize: 18, lineHeight: 24, color: C.off },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 }, card: { backgroundColor: C.raised, borderRadius: 18, borderWidth: 1, borderColor: C.hair, padding: 14, gap: 10 },
  btn: { minHeight: 52, borderRadius: 16, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }, btnSmall: { minHeight: 44, borderRadius: 13, paddingHorizontal: 14 },
  btn_gold: { backgroundColor: C.gold }, btn_green: { backgroundColor: C.on }, btn_glass: { backgroundColor: C.graphite, borderWidth: 1, borderColor: C.hairHi }, btn_danger: { backgroundColor: 'rgba(255,107,94,0.14)' },
  chip: { minHeight: 40, borderRadius: 20, paddingHorizontal: 14, borderWidth: 1, borderColor: C.hairHi, flexDirection: 'row', alignItems: 'center', gap: 7 }, chipOn: { backgroundColor: C.goldSoft, borderColor: C.gold },
  dot: { width: 8, height: 8, borderRadius: 4 }, strip: { marginHorizontal: -16, flexGrow: 0 }, stripIn: { paddingHorizontal: 16, gap: 8 }, wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  badge: { borderWidth: 1, borderRadius: 9, paddingHorizontal: 8, paddingVertical: 3 }, round: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.graphite, borderWidth: 1, borderColor: C.hairHi, alignItems: 'center', justifyContent: 'center' },
  field: { minHeight: 50, borderRadius: 14, borderWidth: 1, borderColor: C.hairHi, backgroundColor: C.black, color: C.off, fontFamily: F.text, fontSize: 16, paddingHorizontal: 14 },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 64 }, page: { flex: 1, backgroundColor: C.black }, column: { width: '100%', maxWidth: WIDE, alignSelf: 'center', paddingHorizontal: 16 },
  head: { paddingBottom: 12, gap: 8 }, body: { paddingBottom: 32, gap: 14 }, footer: { borderTopWidth: 1, borderColor: C.hair, backgroundColor: C.raised, paddingTop: 12 },
  count: { position: 'absolute', top: -4, right: -4, minWidth: 20, height: 20, borderRadius: 10, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  toast: { position: 'absolute', left: 16, right: 16, alignItems: 'center', zIndex: 50 }, toastIn: { backgroundColor: C.graphite, borderWidth: 1, borderRadius: 16, paddingHorizontal: 18, paddingVertical: 12, maxWidth: 480 },
});
