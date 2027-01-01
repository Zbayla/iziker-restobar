import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { ACTIVE, bill, money, orderItems, serveItems, staffName, tableOf, waited } from '../../core/rules.mjs';
import { act, useStore } from '../../core/store';
import { Btn, Card, Chip, Chips, Empty, Icon, Page, Row, T, useNow } from '../../ui/kit';
import { ItemLine } from '../../ui/items';
import { C } from '../../ui/theme';

export default function Orders() {
  const { data, me } = useStore();
  const now = useNow();
  const [mine, setMine] = useState(me?.role === 'server');
  const [all, setAll] = useState(false);
  const rows = data.orders.filter((o) => o.open).map((o) => {
    const items = orderItems(data, o.id);
    return { o, items, t: tableOf(data, o.tableId) || { label: 'Removed table' }, ready: items.filter((i) => i.status === 'ready'), busy: items.some((i) => ACTIVE.includes(i.status)) };
  }).filter((x) => !mine || x.t.serverId === me?.id || x.o.serverId === me?.id);
  const shown = rows.filter((x) => all || x.busy).sort((a, b) => b.ready.length - a.ready.length || a.o.openedAt - b.o.openedAt);
  return (
    <Page title="Orders">
      <Chips>
        <Chip title={`In progress ${rows.filter((x) => x.busy).length}`} on={!all} onPress={() => setAll(false)} />
        <Chip title={`All open ${rows.length}`} on={all} onPress={() => setAll(true)} />
        <Chip title="My tables" on={mine} onPress={() => setMine(!mine)} />
      </Chips>
      {shown.map(({ o, items, t, ready }) => (
        <Card key={o.id} style={ready.length ? { borderColor: C.on } : null}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Open ${t.label}`} onPress={() => router.push(`/table/${o.tableId}`)}>
            <Row><View style={{ flex: 1 }}><T kind="h2">{t.label}</T><T kind="small">{[staffName(data, t.serverId || o.serverId), `${waited(o.openedAt, now)} min`, money(bill(data, o).total)].filter(Boolean).join(' · ')}</T></View><Icon name="chevron-forward" size={18} color={C.smoke} /></Row>
          </Pressable>
          {items.filter((i) => i.status !== 'void' && (all || i.status !== 'served')).map((i) => <ItemLine key={i.id} item={i} controls />)}
          {ready.length > 1 ? <Btn small tone="green" title={`All ${ready.length} served`} onPress={() => act(serveItems, ready.map((i) => i.id))} /> : null}
        </Card>
      ))}
      {!shown.length ? <Empty icon="receipt-outline" title="Nothing waiting" text={mine ? 'Orders from your tables appear here.' : 'Open orders appear here.'} /> : null}
    </Page>
  );
}
