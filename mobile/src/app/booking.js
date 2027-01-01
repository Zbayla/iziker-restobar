import { useState } from 'react';
import { View } from 'react-native';
import { addBooking, addDays, freeTables, localDate, localTime, minutes } from '../core/rules.mjs';
import { act, toast, uid, useStore } from '../core/store';
import { Btn, Chip, Chips, Field, goBack, Row, Sheet, Stepper, T, useBusy, Wrap } from '../ui/kit';
import { C } from '../ui/theme';
import { dayName } from './(tabs)/bookings';

const TIMES = Array.from({ length: 26 }, (_, i) => 660 + i * 30).map((m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);

export default function Booking() {
  const { data } = useStore();
  const today = localDate();
  const coming = (date) => TIMES.filter((t) => date !== today || minutes(t) > minutes(localTime()));
  const firstDay = coming(today).length ? today : addDays(today, 1);
  const [b, setB] = useState({ name: '', phone: '', email: '', date: firstDay, time: coming(firstDay).find((t) => t >= '19:00') || coming(firstDay)[0], party: 2, tableId: '', notes: '' });
  const [key] = useState(uid);
  const [busy, once] = useBusy();
  const put = (more) => setB((old) => ({ ...old, ...more }));
  const tables = freeTables(data, b);
  const tableId = tables.some((t) => t.id === b.tableId) ? b.tableId : tables[0]?.id || '';
  const pickDay = (date) => put({ date, time: coming(date).includes(b.time) ? b.time : coming(date)[0] });
  const save = () => once(() => act(addBooking, { ...b, tableId }, key)).then((ok) => { if (ok) { toast(`Booked for ${b.name.trim()}`, 'good'); goBack(); } });
  return (
    <Sheet title="New booking" footer={<Btn title={tables.length ? 'Save booking' : 'No table free at this time'} disabled={!tables.length} busy={busy} onPress={save} />}>
      <Row style={{ justifyContent: 'space-between' }}><T kind="bold">Guests</T><Stepper what="guests" value={b.party} onChange={(party) => put({ party })} /></Row>
      <Row style={{ justifyContent: 'space-between' }}><T kind="bold">When</T><T kind="bold" color={C.gold}>{dayName(b.date, today)}, {b.time}</T></Row>
      <Chips>{Array.from({ length: 30 }, (_, n) => addDays(today, n)).filter((d) => coming(d).length).map((d) => <Chip key={d} title={dayName(d, today)} on={b.date === d} onPress={() => pickDay(d)} />)}</Chips>
      <Chips>{coming(b.date).map((t) => <Chip key={t} title={t} on={b.time === t} onPress={() => put({ time: t })} />)}</Chips>
      <View style={{ gap: 8 }}><T kind="small">{tables.length ? 'Free tables' : 'No table fits. Try another time or fewer guests.'}</T><Wrap>{tables.map((t) => <Chip key={t.id} title={`${t.label} · ${t.seats}`} on={tableId === t.id} onPress={() => put({ tableId: t.id })} />)}</Wrap></View>
      <Field label="Name" autoComplete="off" autoCapitalize="words" value={b.name} onChangeText={(name) => put({ name })} />
      <Field label="Phone" autoComplete="off" keyboardType="phone-pad" value={b.phone} onChangeText={(phone) => put({ phone })} />
      <Field label="Email (optional)" autoComplete="off" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} value={b.email} onChangeText={(email) => put({ email })} />
      <Field label="Notes (optional)" value={b.notes} onChangeText={(notes) => put({ notes })} />
    </Sheet>
  );
}
