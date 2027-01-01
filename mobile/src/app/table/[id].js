import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { assign, bill, CAN_ORDER, cleaned, guestsLeft, liveItems, money, openOrder, orderItems, pay, seat, serveItems, staffName, STATUS_LABEL, tableOf } from '../../core/rules.mjs';
import { act, useStore } from '../../core/store';
import { Badge, Btn, Chip, Empty, goBack, Row, Sheet, T, useBusy, Wrap } from '../../ui/kit';
import { ItemLine } from '../../ui/items';
import { TABLE } from '../../ui/theme';

export default function TableSheet() {
  const { id } = useLocalSearchParams();
  const { data, me } = useStore();
  const [busy, once] = useBusy();
  const t = tableOf(data, id);
  if (!t || !me) return <Sheet title="Table"><Empty icon="grid-outline" title="This table was removed" text="An admin changed the floor plan." /></Sheet>;
  const waiterRole = me.role === 'admin' || me.role === 'server';
  const order = openOrder(data, id);
  const items = order ? orderItems(data, order.id) : [];
  const ready = items.filter((i) => i.status === 'ready');
  const empty = order && !liveItems(data, order.id).length;
  const go = (path) => router.replace(path);
  const run = (...a) => once(() => act(...a));
  return (
    <Sheet title={t.label} sub={`${t.zone}, ${t.seats} seats${t.serverId ? ` · ${staffName(data, t.serverId)}` : ''}`}
      footer={waiterRole ? <>
        {['free', 'reserved'].includes(t.status) ? <Btn title="Seat guests" busy={busy} onPress={() => run(seat, id)} /> : null}
        {CAN_ORDER.includes(t.status) ? <Btn title={order ? 'Add to the order' : 'Take the order'} icon="add" onPress={() => go(`/order/${id}`)} /> : null}
        {order && !empty ? <Btn tone="glass" title={`Bill  ${money(bill(data, order).due)}`} onPress={() => go(`/bill/${id}`)} /> : null}
        {empty ? <Btn tone="glass" title="Close the empty bill" busy={busy} onPress={() => run(pay, id, 'cash')} /> : null}
        {t.status === 'paid' || (t.status === 'seated' && !order) ? <Btn tone="glass" title="Guests left" busy={busy} onPress={() => run(guestsLeft, id)} /> : null}
        {t.status === 'dirty' ? <Btn tone="green" title="Cleaned, table is ready" busy={busy} onPress={async () => { if (await run(cleaned, id)) goBack(); }} /> : null}
      </> : null}>
      <Row><Badge title={STATUS_LABEL[t.status]} color={TABLE[t.status]} /></Row>
      {items.length ? <View style={{ gap: 12 }}>{items.map((i) => <ItemLine key={i.id} item={i} controls={waiterRole} />)}</View> : null}
      {waiterRole && ready.length > 1 ? <Btn small tone="green" title={`All ${ready.length} served`} onPress={() => act(serveItems, ready.map((i) => i.id))} /> : null}
      {waiterRole ? <View style={{ gap: 8 }}><T kind="small">Waiter</T><Wrap>
        {data.staff.filter((x) => ['admin', 'server'].includes(x.role) && !x.off).map((x) => <Chip key={x.id} title={x.name} on={t.serverId === x.id} onPress={() => act(assign, id, t.serverId === x.id ? '' : x.id)} />)}
      </Wrap></View> : null}
    </Sheet>
  );
}
