import { View } from 'react-native';
import { ACTIVE, readyItem, staffName, startItems, tableOf, waited } from '../core/rules.mjs';
import { act, uid, useStore } from '../core/store';
import { Badge, Btn, Card, Empty, Page, Row, T, useNow } from './kit';
import { Details } from './items';
import { C } from './theme';

const LATE = 20; // minutes, as on the website

export default function Station({ station, title }) {
  const { data } = useStore();
  const now = useNow();
  const items = data.items.filter((i) => i.station === station && ACTIVE.includes(i.status));
  const tickets = [...new Set(items.map((i) => i.orderId))].map((id) => {
    const list = items.filter((i) => i.orderId === id);
    const work = list.filter((i) => i.status !== 'ready');
    return { id, list, work, t: tableOf(data, list[0].tableId) || { label: 'Removed table' }, since: Math.min(...(work.length ? work : list).map((i) => i.createdAt || now)) };
  }).sort((a, b) => !!b.work.length - !!a.work.length || a.since - b.since);
  return (
    <Page title={title}>
      {tickets.map(({ id, list, work, t, since }) => {
        const min = waited(since, now);
        const fresh = list.filter((i) => i.status === 'received');
        return (
          <Card key={id} style={[min >= LATE && work.length ? { borderColor: C.red } : null, !work.length && { opacity: 0.6 }]}>
            <Row><View style={{ flex: 1 }}><T kind="h2" style={{ fontSize: 22, lineHeight: 28 }}>{t.label}</T><T kind="small">{staffName(data, t.serverId)}</T></View>
              {work.length ? <T kind="bold" color={min >= LATE ? C.red : C.fog} style={{ fontSize: 18 }}>{min} min</T> : <T kind="small">Waiting for the waiter</T>}</Row>
            {list.map((i) => (
              <Row key={i.id} style={{ alignItems: 'flex-start', minHeight: 48 }}>
                <View style={{ flex: 1, gap: 3 }}><T kind="bold" style={{ fontSize: 18 }}>{i.qty}× {i.name}</T>{i.seat ? <T kind="small">Seat {i.seat}</T> : null}<Details item={i} /></View>
                {i.status === 'preparing' ? <Btn small tone="green" title="Mark ready" label={`${i.name} ready`} onPress={() => act(readyItem, i.id, uid())} /> : <Badge title={i.status === 'ready' ? 'Ready' : 'New'} color={i.status === 'ready' ? C.on : C.blue} />}
              </Row>
            ))}
            {fresh.length ? <Btn title={fresh.length === list.length ? 'Start' : `Start ${fresh.length} new`} label={`Start ${t.label}`} onPress={() => act(startItems, fresh[0].id, uid())} /> : null}
          </Card>
        );
      })}
      {!tickets.length ? <Empty icon="checkmark-circle-outline" title="All caught up" text={`New ${station === 'bar' ? 'drinks' : 'dishes'} appear here when a waiter sends an order.`} /> : null}
    </Page>
  );
}
