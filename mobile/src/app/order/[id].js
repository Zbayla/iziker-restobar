import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Cart from '../../core/cart.mjs';
import { happyHour, MAX_QTY, money, priceOf, QUICK_NOTES, sendOrder, tableOf } from '../../core/rules.mjs';
import { act, refresh, setCart, toast, uid, useStore } from '../../core/store';
import { Btn, Card, Chip, Chips, Empty, Field, goBack, Round, Row, Stepper, T, useBusy, WIDE, Wrap } from '../../ui/kit';
import { C } from '../../ui/theme';

export default function Order() {
  const { id } = useLocalSearchParams();
  const { data, carts } = useStore();
  const { top, bottom } = useSafeAreaInsets();
  const [category, setCategory] = useState('All');
  const [seat, setSeat] = useState(0);
  const [review, setReview] = useState(false);
  const [retry, setRetry] = useState(false);
  const [busy, once] = useBusy();
  const t = tableOf(data, id);
  const cart = carts[id];
  const lines = cart ? cart.lines : [];
  const change = (f) => setCart(id, f);

  // A dish that turns out to have arrived after all leaves the list, so it cannot be sent twice.
  useEffect(() => {
    if (busy || !lines.length) return;
    const arrived = new Set(data.items.map((i) => i.id));
    if (lines.some((l) => arrived.has('i' + l.id))) setCart(id, (all) => all.filter((l) => !arrived.has('i' + l.id)));
  }, [data.items, lines, busy, id]);

  if (!t) return <View style={[s.page, { paddingTop: top }]}><Empty icon="grid-outline" title="This table was removed" text="" /><Btn tone="glass" title="Back" onPress={goBack} /></View>;
  const dish = (menuId) => data.menu.find((m) => m.id === menuId);
  const count = lines.reduce((a, l) => a + l.qty, 0);
  const total = lines.reduce((a, l) => a + (dish(l.menuId) ? priceOf(data, dish(l.menuId)) * l.qty : 0), 0);
  const categories = ['All', ...new Set(data.menu.map((m) => m.category))];
  const reviewing = review && count > 0;
  const send = () => once(async () => {
    // After a failed try, first find out what did arrive.
    if (retry && !(await refresh())) return;
    if (await act(sendOrder, id, lines, cart.key)) { setCart(id, () => []); toast(`${t.label}: order sent`, 'good'); goBack(); } else setRetry(true);
  });

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.page}>
      <Row style={[s.column, { paddingTop: top + 8, paddingBottom: 12 }]}>
        <Round icon="chevron-back" label={reviewing ? 'Back to the menu' : 'Back'} onPress={() => (reviewing ? setReview(false) : goBack())} />
        <View style={{ flex: 1 }}><T kind="h1" accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit>{reviewing ? 'Check' : t.label}</T><T kind="small">{reviewing ? t.label : happyHour(data) ? 'Happy hour: drinks 20% off' : `${t.zone}, ${t.seats} seats`}</T></View>
      </Row>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.column, { gap: 12, paddingBottom: 24 }]}>
        {reviewing ? lines.map((l) => {
          const m = dish(l.menuId) || { name: 'Removed dish', ingredients: [] };
          return (
            <Card key={l.id}>
              <Row><View style={{ flex: 1 }}><T kind="bold" style={{ fontSize: 17 }}>{m.name}</T><T kind="small">{l.seat ? `Seat ${l.seat}` : 'Shared'}</T></View>
                <Stepper what={m.name} min={0} max={MAX_QTY} value={l.qty} onChange={(q) => change((all) => Cart.setQty(all, l.id, q))} /></Row>
              {(m.ingredients || []).length ? <><T kind="small">{l.qty > 1 && !l.removed.length ? 'Leave out of one portion' : 'Leave out'}</T>
                <Wrap>{m.ingredients.map((x) => <Chip key={x} title={x} strike={l.removed.includes(x)} on={l.removed.includes(x)} onPress={() => change((all) => Cart.toggleRemoved(all, l.id, x, uid()))} />)}</Wrap></> : null}
              <Chips>{QUICK_NOTES.map((n) => <Chip key={n} title={n} on={l.note.split(', ').includes(n)} onPress={() => change((all) => Cart.setNote(all, l.id, Cart.toggleWord(l.note, n)))} />)}</Chips>
              <Field placeholder="Allergy, extras, how to cook" maxLength={120} value={l.note} onChangeText={(v) => change((all) => Cart.setNote(all, l.id, v))} />
            </Card>
          );
        }) : <>
          <Chips>{categories.map((c) => <Chip key={c} title={c} on={category === c} onPress={() => setCategory(c)} />)}</Chips>
          {t.seats > 1 ? <Chips>{Array.from({ length: t.seats + 1 }, (_, n) => <Chip key={n} title={n ? `Seat ${n}` : 'Shared'} on={seat === n} onPress={() => setSeat(n)} />)}</Chips> : null}
          {data.menu.filter((m) => category === 'All' || m.category === category).map((m) => {
            const n = Cart.count(lines, m.id, seat);
            const all = lines.filter((l) => l.menuId === m.id).reduce((a, l) => a + l.qty, 0);
            const left = m.stock == null ? null : m.stock - all;
            return (
              <Row key={m.id} style={[s.dish, n > 0 && { borderColor: C.gold }, m.soldOut && { opacity: 0.45 }]}>
                <View style={{ flex: 1 }}><T kind="bold">{m.name}</T><T kind="small">{money(priceOf(data, m))}{m.soldOut ? ' · Sold out' : left != null && left <= 5 ? ` · ${left} left` : ''}</T></View>
                {n ? <><Round icon="remove" label={`One less ${m.name}`} onPress={() => change((x) => Cart.take(x, m.id, seat))} /><T kind="bold" style={{ fontSize: 18, minWidth: 22, textAlign: 'center' }}>{n}</T></> : null}
                <Round gold icon="add" label={`Add ${m.name}`} disabled={m.soldOut || left === 0} onPress={() => change((x) => Cart.add(x, m.id, seat, uid()))} />
              </Row>
            );
          })}
          {!data.menu.length ? <Empty icon="restaurant-outline" title="The menu is empty" text="An admin adds dishes in the web app." /> : null}
        </>}
      </ScrollView>
      {count ? (
        <View style={[s.bar, { paddingBottom: bottom + 12 }]}><Row style={s.column}>
          {reviewing ? <View style={{ flex: 1 }}><T kind="small">{count} {count === 1 ? 'item' : 'items'}</T><T kind="bold" style={{ fontSize: 20 }}>{money(total)}</T></View>
            : <Btn tone="glass" title={`Check ${count} · ${money(total)}`} onPress={() => setReview(true)} style={{ flex: 1 }} />}
          <Btn title={retry ? 'Send again' : 'Send'} icon="arrow-up" busy={busy} onPress={send} style={{ minWidth: 120 }} />
        </Row></View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.black }, column: { width: '100%', maxWidth: WIDE, alignSelf: 'center', paddingHorizontal: 16 },
  dish: { minHeight: 68, backgroundColor: C.raised, borderRadius: 18, borderWidth: 1, borderColor: C.hair, paddingHorizontal: 14, paddingVertical: 10 },
  bar: { borderTopWidth: 1, borderColor: C.hair, backgroundColor: C.raised, paddingTop: 12 },
});
