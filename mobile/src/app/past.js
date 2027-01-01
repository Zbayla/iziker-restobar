import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { localDate, localTime, money } from '../core/rules.mjs';
import { history, useStore } from '../core/store';
import { BackPage } from '../ui/back';
import { Btn, Card, Empty, Field, Row, T, useLoad } from '../ui/kit';
import { C } from '../ui/theme';

const day = (at) => new Date(localDate(at) + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

export default function Past() {
  const { demo } = useStore();
  const [text, setText] = useState('');
  const [open, setOpen] = useState('');
  const { data, error, loading, again } = useLoad(() => history({ text: text.trim() }), [text.trim(), demo]);
  const orders = data ? data.orders : [];
  return (
    <BackPage title="Past orders" sub={data ? (data.total > orders.length ? `Newest ${orders.length} of ${data.total}` : `${data.total} found`) : 'Loading…'}
      top={<Field placeholder="Table, waiter or dish" value={text} onChangeText={setText} autoCorrect={false} />}>
      {error ? <Card><T>{error}</T><Btn small tone="glass" title="Try again" onPress={again} /></Card> : null}
      {orders.map((o) => (
        <Pressable key={o.id} accessibilityRole="button" accessibilityState={{ expanded: open === o.id }} accessibilityLabel={`${o.tableLabel}, ${money(o.total)}, ${day(o.updatedAt)} ${localTime(o.updatedAt)}`} onPress={() => setOpen(open === o.id ? '' : o.id)}>
          <Card style={{ opacity: loading ? 0.7 : 1 }}>
            <Row><View style={{ flex: 1 }}><T kind="bold">{o.tableLabel}</T><T kind="small">{day(o.updatedAt)}, {localTime(o.updatedAt)}{o.serverName ? ` · ${o.serverName}` : ''}</T></View><T kind="bold" color={C.gold}>{money(o.total)}</T></Row>
            {open === o.id ? <View style={{ gap: 6, borderTopWidth: 1, borderColor: C.hair, paddingTop: 10 }}>
              {o.items.map((i, n) => <Row key={i.id || n}><T style={{ flex: 1 }} color={i.status === 'void' ? C.ash : C.off}>{i.qty}× {i.name}{i.status === 'void' ? ' (cancelled)' : ''}{i.note ? ` · ${i.note}` : ''}</T><T>{i.status === 'void' ? '' : money(i.qty * i.price)}</T></Row>)}
              <T kind="small">{[+o.discountPct ? `${o.discountPct}% discount` : '', +o.tip ? `${money(o.tip)} tip` : '', o.paymentMethod ? `paid by ${o.paymentMethod}` : ''].filter(Boolean).join(' · ')}</T>
            </View> : null}
          </Card>
        </Pressable>
      ))}
      {data && !orders.length && !error ? <Empty icon="receipt-outline" title="Nothing found" text="Try a table, a waiter or a dish." /> : null}
    </BackPage>
  );
}
