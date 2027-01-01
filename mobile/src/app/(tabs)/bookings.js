import { useState } from 'react';
import { Alert, Linking, Platform, View } from 'react-native';
import { router } from 'expo-router';
import { actOnBooking, addDays, localDate, tableOf } from '../../core/rules.mjs';
import { act, useStore } from '../../core/store';
import { Badge, Btn, Card, Chip, Chips, Empty, Page, Round, Row, T } from '../../ui/kit';
import { C } from '../../ui/theme';

const LOOK = { booked: ['Booked', C.blue], seated: ['Seated', C.yellow], completed: ['Completed', C.gold], cancelled: ['Cancelled', C.ash], no_show: ['No-show', C.red] };
export const dayName = (date, today) => (date === today ? 'Today' : date === addDays(today, 1) ? 'Tomorrow'
  : new Date(date + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }));
const ask = (title, text, yes, go) => {
  if (Platform.OS === 'web') { if (window.confirm(`${title}\n${text}`)) go(); return; }
  Alert.alert(title, text, [{ text: 'Keep it', style: 'cancel' }, { text: yes, style: 'destructive', onPress: go }]);
};

export default function Bookings() {
  const { data } = useStore();
  const today = localDate();
  const [when, setWhen] = useState('today');
  const rows = data.reservations.filter((r) => (when === 'today' ? r.date === today : r.date > today)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const count = (later) => data.reservations.filter((r) => r.status === 'booked' && (later ? r.date > today : r.date === today)).length;
  return (
    <Page title="Bookings" action={<Round gold icon="add" label="New booking" onPress={() => router.push('/booking')} />}>
      <Chips><Chip title={`Today ${count(false)}`} on={when === 'today'} onPress={() => setWhen('today')} /><Chip title={`Coming up ${count(true)}`} on={when === 'later'} onPress={() => setWhen('later')} /></Chips>
      {rows.map((r) => (
        <Card key={r.id} style={r.status !== 'booked' && { opacity: 0.65 }}>
          <Row><View style={{ flex: 1 }}><T kind="h2">{when === 'today' ? r.time : `${dayName(r.date, today)}, ${r.time}`}</T><T kind="bold">{r.name}</T></View><Badge title={LOOK[r.status][0]} color={LOOK[r.status][1]} /></Row>
          <T kind="small">{r.party} {r.party === 1 ? 'guest' : 'guests'} · {(tableOf(data, r.tableId) || { label: 'No table yet' }).label}{r.notes ? ` · ${r.notes}` : ''}</T>
          {r.status === 'booked' ? (
            <Row style={{ flexWrap: 'wrap' }}>
              {r.date === today ? <Btn small title="Seat" label={`Seat ${r.name}`} onPress={() => act(actOnBooking, r.id, 'seated')} /> : null}
              {r.phone ? <Btn small tone="glass" icon="call-outline" label={`Call ${r.name}`} onPress={() => Linking.openURL('tel:' + r.phone.replace(/[^+\d]/g, ''))} /> : null}
              {r.date === today ? <Btn small tone="glass" title="No-show" onPress={() => ask('No-show?', `${r.name}, ${r.time}`, 'Mark no-show', () => act(actOnBooking, r.id, 'no_show'))} /> : null}
              <Btn small tone="danger" title="Cancel" label={`Cancel ${r.name}`} onPress={() => ask('Cancel this booking?', `${r.name}, ${r.time}`, 'Cancel booking', () => act(actOnBooking, r.id, 'cancelled'))} />
            </Row>
          ) : null}
        </Card>
      ))}
      {!rows.length ? <Empty icon="calendar-outline" title={when === 'today' ? 'No bookings today' : 'Nothing booked ahead'} text="Tap + to add one." /> : null}
    </Page>
  );
}
