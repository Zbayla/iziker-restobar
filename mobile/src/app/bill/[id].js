import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { ACTIVE, bill, cents, discountsFor, liveItems, money, openOrder, pay, setBill, staffName, tableOf, tipFor } from '../../core/rules.mjs';
import { act, toast, useStore } from '../../core/store';
import { Btn, Card, Chip, Empty, Field, goBack, Line, Row, Sheet, T, useBusy, Wrap } from '../../ui/kit';
import { C } from '../../ui/theme';

export default function Bill() {
  const { id } = useLocalSearchParams();
  const { data, me } = useStore();
  const [people, setPeople] = useState(1);
  const [typing, setTyping] = useState(null);
  const [busy, once] = useBusy();
  const t = tableOf(data, id) || { label: 'Table' };
  const o = openOrder(data, id);
  if (!o || !me) return <Sheet title="Bill" sub={t.label}><Empty icon="receipt-outline" title="This bill is closed" text="It may have been paid on another device." /></Sheet>;
  const items = liveItems(data, o.id);
  const b = bill(data, o, people);
  const open = items.filter((i) => ACTIVE.includes(i.status)).length;
  const save = (change) => act(setBill, o.id, change);
  const saveTyped = () => { const v = Number((typing || '0').replace(',', '.')); setTyping(null); save({ tip: v }); };
  const close = (method) => once(async () => { if (await act(pay, id, method)) { toast(`${t.label} paid by ${method}`, 'good'); goBack(); } });
  const waiter = staffName(data, t.serverId) || staffName(data, o.serverId) || 'the waiter';
  const standard = [0, 5, 10, 15].find((p) => cents(tipFor(data, o, p)) === cents(o.tip));
  return (
    <Sheet title="Bill" sub={t.label} footer={<>
      <Row style={{ justifyContent: 'space-between' }}><T kind="bold">To pay</T><T kind="h1" color={C.gold}>{money(b.due)}</T></Row>
      {open ? <T kind="small" color={C.yellow}>{open} {open === 1 ? 'item is' : 'items are'} not served yet. Serve or remove {open === 1 ? 'it' : 'them'} first.</T> : null}
      <Row><Btn title="Paid by card" busy={busy} disabled={!!open || typing !== null} onPress={() => close('card')} style={{ flex: 1 }} /><Btn tone="glass" title="Paid in cash" busy={busy} disabled={!!open || typing !== null} onPress={() => close('cash')} style={{ flex: 1 }} /></Row>
    </>}>
      <Card>
        {items.map((i) => <Line key={i.id} left={`${i.qty}× ${i.name}`} right={money(i.price * i.qty)} />)}
        <Line left="Subtotal" right={money(b.subtotal)} strong />
        {b.discount ? <Line left={`Discount ${o.discountPct}%`} right={`-${money(b.discount)}`} color={C.on} /> : null}
        {b.tip ? <Line left={o.tipTo === 'team' ? 'Tip for the team' : `Tip for ${waiter}`} right={money(b.tip)} color={C.gold} /> : null}
      </Card>
      <View style={{ gap: 8 }}><T kind="small">Discount</T><Wrap>{discountsFor(me).map((p) => <Chip key={p} title={p ? `${p}%` : 'None'} on={(o.discountPct || 0) === p} onPress={() => save({ discountPct: p })} />)}</Wrap></View>
      <View style={{ gap: 8 }}><T kind="small">Tip</T>
        <Wrap>{[0, 5, 10, 15].map((p) => <Chip key={p} title={p ? `${p}%` : 'None'} on={typing === null && standard === p} onPress={() => { setTyping(null); save({ tip: tipFor(data, o, p) }); }} />)}
          <Chip title={standard === undefined && typing === null ? money(o.tip) : 'Other'} on={typing !== null || standard === undefined} onPress={() => setTyping(o.tip ? String(o.tip) : '')} /></Wrap>
        {typing !== null ? <Row><Field autoFocus placeholder="Tip in €" keyboardType="decimal-pad" value={typing} onChangeText={setTyping} onSubmitEditing={saveTyped} style={{ flex: 1 }} /><Btn title="Set tip" onPress={saveTyped} /></Row> : null}
        {b.tip ? <Wrap><Chip title={`To ${waiter}`} on={o.tipTo !== 'team'} onPress={() => save({ tipTo: 'waiter' })} /><Chip title="Shared with the team" on={o.tipTo === 'team'} onPress={() => save({ tipTo: 'team' })} /></Wrap> : null}
      </View>
      <View style={{ gap: 8 }}><T kind="small">Split equally</T><Wrap>{[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <Chip key={n} title={n === 1 ? 'No split' : String(n)} on={people === n} onPress={() => setPeople(n)} />)}</Wrap>
        {people > 1 ? <Card>{b.shares.map((x, n) => <Line key={n} left={`Person ${n + 1}`} right={money(x)} />)}</Card> : null}
      </View>
      <T kind="small">This records the payment. Charge the card on your payment terminal.</T>
    </Sheet>
  );
}
