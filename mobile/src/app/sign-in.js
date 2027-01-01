import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { demoState } from '../core/demo.mjs';
import { ROLE_LABEL } from '../core/rules.mjs';
import { buzz, loadStaff, signIn, startDemo, useStore } from '../core/store';
import { Btn, Icon, Mark, Round, Row, T, useBusy } from '../ui/kit';
import { C, F } from '../ui/theme';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back'];

export default function SignIn() {
  const { staff, link, message } = useStore();
  const { top, bottom } = useSafeAreaInsets();
  const [who, setWho] = useState(null);
  const [demo, setDemo] = useState(false);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, once] = useBusy();
  const people = demo ? demoState().staff : staff;
  const choose = (p) => { buzz(); if (demo) return startDemo(p.id); setWho(p); setPin(''); setError(p.off ? 'This account is locked. Ask an admin.' : ''); };
  const press = (k) => { buzz(); setError(''); setPin((v) => (k === 'back' ? v.slice(0, -1) : (v + k).slice(0, 6))); };
  const submit = () => once(async () => { const e = await signIn(who.id, pin); if (e) { setError(e); setPin(''); } });

  return (
    <ScrollView style={{ backgroundColor: C.black }} contentContainerStyle={[s.page, { paddingTop: top + 36, paddingBottom: bottom + 24 }]}
      refreshControl={<RefreshControl refreshing={false} onRefresh={loadStaff} tintColor={C.gold} />}>
      <View style={{ alignItems: 'center', gap: 12 }}>
        <Mark on={demo || link !== 'offline'} />
        <T kind="h1" accessibilityRole="header" style={{ fontSize: 34, lineHeight: 42 }}>Restobar</T>
      </View>
      {who ? (
        <View style={{ gap: 18 }}>
          <Row><Round icon="chevron-back" label="Choose another name" onPress={() => { setWho(null); setError(''); }} />
            <View style={{ flex: 1 }}><T kind="bold" style={{ fontSize: 18 }}>{who.name}</T><T kind="small">Enter your PIN, the same as on the web</T></View></Row>
          <Row style={{ justifyContent: 'center', height: 22, gap: 14 }} accessible accessibilityLabel={`${pin.length} digits entered`}>
            {Array.from({ length: Math.max(4, pin.length) }, (_, i) => <View key={i} style={[s.dot, i < pin.length && { backgroundColor: C.gold, borderColor: C.gold }]} />)}
          </Row>
          <T kind="mid" color={C.red} style={{ textAlign: 'center', minHeight: 22 }} accessibilityLiveRegion="polite">{error}</T>
          <View style={s.pad}>
            {KEYS.map((k) => (k ? (
              <Pressable key={k} accessibilityRole="button" accessibilityLabel={k === 'back' ? 'Delete last digit' : k} disabled={busy || who.off} onPress={() => press(k)} style={({ pressed }) => [s.key, pressed && { backgroundColor: C.graphite }]}>
                {k === 'back' ? <Icon name="backspace-outline" size={26} /> : <T style={{ fontFamily: F.mid, fontSize: 28, lineHeight: 36 }}>{k}</T>}
              </Pressable>
            ) : <View key="gap" style={[s.key, { backgroundColor: 'transparent', borderColor: 'transparent' }]} />))}
          </View>
          <Btn title="Sign in" busy={busy} disabled={pin.length < 4 || who.off} onPress={submit} />
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          <T kind="small" style={{ textAlign: 'center' }}>{demo ? 'Sample restaurant. Choose whose job to try.' : message || 'Choose your name'}</T>
          {people && people.map((p) => (
            <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`${p.name}, ${ROLE_LABEL[p.role]}`} onPress={() => choose(p)} style={({ pressed }) => [s.person, pressed && { backgroundColor: C.graphite }]}>
              <View style={s.initial}><T kind="bold" color={C.gold}>{p.name.slice(0, 1)}</T></View>
              <T kind="bold" style={{ flex: 1 }} numberOfLines={1}>{p.name}</T><T kind="small">{ROLE_LABEL[p.role]}</T><Icon name="chevron-forward" size={18} color={C.smoke} />
            </Pressable>
          ))}
          {!people && link === 'offline' ? <><T style={{ textAlign: 'center' }}>No connection to the restaurant.</T><Btn tone="glass" title="Try again" onPress={loadStaff} /></> : null}
          {!people && link !== 'offline' ? <T kind="small" style={{ textAlign: 'center', paddingVertical: 24 }}>Loading the team…</T> : null}
          <Btn tone="glass" title={demo ? 'Back to staff sign-in' : 'Try it with sample data'} onPress={() => setDemo(!demo)} style={{ marginTop: 8 }} />
        </View>
      )}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  page: { flexGrow: 1, width: '100%', maxWidth: 420, alignSelf: 'center', paddingHorizontal: 20, gap: 28 },
  person: { minHeight: 62, borderRadius: 18, borderWidth: 1, borderColor: C.hair, backgroundColor: C.raised, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12 },
  initial: { width: 38, height: 38, borderRadius: 12, backgroundColor: C.goldSoft, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: C.smoke },
  pad: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  key: { width: '31.5%', height: 64, borderRadius: 18, backgroundColor: C.raised, borderWidth: 1, borderColor: C.hair, alignItems: 'center', justifyContent: 'center' },
});
