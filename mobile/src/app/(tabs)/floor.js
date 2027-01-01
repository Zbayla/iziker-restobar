import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { bill, IN_SERVICE, openOrder, staffName, STATUS_LABEL, TABLE_STATUS, waited } from '../../core/rules.mjs';
import { useStore } from '../../core/store';
import { Chip, Chips, Empty, Page, Round, T, useNow } from '../../ui/kit';
import { C, TABLE } from '../../ui/theme';

const short = (status) => (status === 'dirty' ? 'Clean' : STATUS_LABEL[status]);

function Table({ t, data, now, style, dim }) {
  const order = openOrder(data, t.id);
  const ready = data.items.filter((i) => i.tableId === t.id && i.status === 'ready').reduce((a, i) => a + i.qty, 0);
  const total = order ? bill(data, order).total : 0;
  const min = order && t.status === 'waiting' && order.openedAt ? waited(order.openedAt, now) : null;
  const waiter = staffName(data, t.serverId);
  const color = TABLE[t.status];
  const facts = [STATUS_LABEL[t.status], `${t.seats} seats`, waiter, ready ? `${ready} ready to serve` : '', min != null ? `${min} minutes` : ''].filter(Boolean).join(', ');
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${t.label}, ${facts}`} onPress={() => router.push(`/table/${t.id}`)}
      style={({ pressed }) => [s.table, { borderColor: color, borderRadius: t.shape === 'round' ? 34 : 16, backgroundColor: IN_SERVICE.includes(t.status) ? color + '26' : C.carbon }, dim && { opacity: 0.25 }, pressed && { opacity: 0.7 }, style]}>
      <T kind="bold" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.15} style={{ fontSize: 14 }}>{t.label}</T>
      <T kind="bold" numberOfLines={1} maxFontSizeMultiplier={1.15} color={color} style={{ fontSize: 12 }}>{short(t.status)}{min != null ? ` ${min}m` : ''}</T>
      <T kind="small" numberOfLines={1} maxFontSizeMultiplier={1.15} style={{ fontSize: 11, lineHeight: 14 }}>{total ? '€' + Math.round(total) : t.seats + ' seats'}{waiter ? ' · ' + waiter.slice(0, 1) : ''}</T>
      {ready ? <View style={s.ready}><T kind="bold" color={C.black} maxFontSizeMultiplier={1.15} style={{ fontSize: 11 }}>{ready} ready</T></View> : null}
    </Pressable>
  );
}

export default function Floor() {
  const { data, me } = useStore();
  const now = useNow();
  const [filter, setFilter] = useState('all');
  const [map, setMap] = useState(true);
  const fits = (t, f) => f === 'all' || (f === 'mine' ? t.serverId === me?.id : t.status === f);
  const count = (f) => data.tables.filter((t) => fits(t, f)).length;
  const busy = data.tables.filter((t) => IN_SERVICE.includes(t.status));
  const shown = data.tables.filter((t) => fits(t, filter));
  const zones = [...new Set(shown.map((t) => t.zone))];
  return (
    <Page title="Floor" action={<Round icon={map ? 'list' : 'map-outline'} label={map ? 'Show as a list' : 'Show as a map'} onPress={() => setMap(!map)} />}>
      <T kind="small">{busy.length} of {data.tables.length} tables in service, {busy.reduce((a, t) => a + t.seats, 0)} seats</T>
      <Chips>
        <Chip title={`All ${count('all')}`} on={filter === 'all'} onPress={() => setFilter('all')} />
        {me && ['admin', 'server'].includes(me.role) ? <Chip title={`Mine ${count('mine')}`} on={filter === 'mine'} onPress={() => setFilter('mine')} /> : null}
        {TABLE_STATUS.filter((x) => count(x) || filter === x).map((x) => <Chip key={x} dot={TABLE[x]} title={`${STATUS_LABEL[x]} ${count(x)}`} on={filter === x} onPress={() => setFilter(filter === x ? 'all' : x)} />)}
      </Chips>
      {!data.tables.length ? <Empty icon="grid-outline" title="No tables yet" text="An admin adds tables in the web app." /> : null}
      {map && data.tables.length ? (
        <View style={s.map}>
          {data.tables.map((t) => {
            const w = Math.max(23, t.w), h = Math.max(15, t.h);
            return <Table key={t.id} t={t} data={data} now={now} dim={!fits(t, filter)} style={{ position: 'absolute', width: `${w}%`, height: `${h}%`, left: `${Math.max(0, Math.min(100 - w, t.x))}%`, top: `${Math.max(0, Math.min(100 - h, t.y))}%` }} />;
          })}
        </View>
      ) : null}
      {!map ? zones.map((z) => (
        <View key={z} style={{ gap: 10 }}><T kind="h2">{z}</T>
          <View style={s.list}>{shown.filter((t) => t.zone === z).map((t) => <Table key={t.id} t={t} data={data} now={now} style={s.cell} />)}</View>
        </View>
      )) : null}
      {!map && !shown.length && data.tables.length ? <T kind="small">No tables match this filter.</T> : null}
    </Page>
  );
}
const s = StyleSheet.create({
  map: { width: '100%', aspectRatio: 0.78, maxHeight: 820, borderRadius: 24, backgroundColor: '#101012', borderWidth: 1, borderColor: C.hair },
  table: { borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', gap: 1, paddingHorizontal: 4 },
  ready: { position: 'absolute', top: -9, alignSelf: 'center', backgroundColor: C.on, borderRadius: 10, paddingHorizontal: 7, paddingVertical: 1 },
  list: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, cell: { width: '31%', height: 86 },
});
