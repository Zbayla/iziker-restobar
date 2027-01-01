import { View } from 'react-native';
import { router } from 'expo-router';
import { serveItems } from '../core/rules.mjs';
import { act } from '../core/store';
import { Badge, Btn, Icon, Row, T } from './kit';
import { C, ITEM, ITEM_LABEL } from './theme';

// What must not be missed about a dish: left-out ingredients, notes and late changes.
export const Details = ({ item }) => (
  <>
    {item.removed && item.removed.length ? <T kind="bold" color={C.red} style={{ fontSize: 14 }}>No {item.removed.join(', no ').toLowerCase()}</T> : null}
    {item.note ? <Row style={{ gap: 5 }}><Icon name="alert-circle" size={15} color={C.red} /><T kind="bold" color={C.red} style={{ fontSize: 14, flex: 1 }}>{item.note}</T></Row> : null}
    {item.edited && item.status !== 'void' ? <T kind="bold" color={C.yellow} style={{ fontSize: 13 }}>Changed by the waiter</T> : null}
  </>
);
export const ItemLine = ({ item, controls }) => (
  <Row style={{ opacity: item.status === 'void' ? 0.45 : 1, alignItems: 'flex-start', minHeight: 44 }}>
    <View style={{ flex: 1, gap: 3 }}>
      <T kind="mid">{item.qty}× {item.name}{item.seat ? <T kind="small">  seat {item.seat}</T> : null}</T>
      <Details item={item} />
      <View style={{ flexDirection: 'row' }}><Badge title={ITEM_LABEL[item.status]} color={ITEM[item.status]} /></View>
    </View>
    {controls && item.status === 'ready' ? <Btn small tone="green" title="Served" label={`${item.name} served`} onPress={() => act(serveItems, [item.id])} /> : null}
    {controls && ['received', 'preparing'].includes(item.status) ? <Btn small tone="glass" title="Change" label={`Change ${item.name}`} onPress={() => router.push(`/item/${item.id}`)} /> : null}
  </Row>
);
