import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { bars, happyHour, money, period, PERIODS, rightNow } from '../../core/rules.mjs';
import { report, setHappyHour, useStore } from '../../core/store';
import { Btn, Card, Chip, Chips, Go, Page, Row, T, Toggle, useBusy, useLoad } from '../../ui/kit';
import { C } from '../../ui/theme';

const short = (date) => new Date(date + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const long = (date) => new Date(date + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

const Figure = ({ label, value, big, tint }) => (
  <View accessible accessibilityLabel={`${label}: ${value}`} style={{ flexBasis: big ? '100%' : '45%', flexGrow: 1 }}>
    <T kind="small">{label}</T><T kind="h1" color={tint} numberOfLines={1} adjustsFontSizeToFit style={big ? { fontSize: 38, lineHeight: 46 } : { fontSize: 22, lineHeight: 29 }}>{value}</T>
  </View>
);
const FEW = 8;
function Lines({ title, rows }) {
  const [all, setAll] = useState(false);
  if (!rows.length) return null;
  return (
  <Card><T kind="h2">{title}</T>
    {(all ? rows : rows.slice(0, FEW)).map(([key, name, more, value]) => <Row key={key}><View style={{ flex: 1 }}><T numberOfLines={1}>{name}</T>{more ? <T kind="small">{more}</T> : null}</View><T kind="bold">{value}</T></Row>)}
    {rows.length > FEW ? <Btn small tone="glass" title={all ? 'Show fewer' : `Show all ${rows.length}`} onPress={() => setAll(!all)} /> : null}
  </Card>
  );
}

// One bar per day, or per week for long periods. Tap a bar to read it.
function Revenue({ days }) {
  const list = bars(days), top = Math.max(1, ...list.map((b) => b.revenue));
  const [picked, setPicked] = useState(null);
  const b = list.find((x) => x.key === picked) || list.at(-1);
  return (
    <Card>
      <T kind="h2">Revenue per {days.length > 31 ? 'week' : 'day'}</T>
      <T kind="small" accessibilityLiveRegion="polite">{b.from === b.to ? long(b.from) : `${short(b.from)} to ${short(b.to)}`}: <T kind="bold" style={{ fontSize: 14 }}>{money(b.revenue)}</T>, {b.bills} {b.bills === 1 ? 'bill' : 'bills'}</T>
      <View style={{ flexDirection: 'row', height: 130, gap: list.length > 14 ? 2 : 6 }}>
        {list.map((x) => (
          <Pressable key={x.key} accessibilityRole="button" accessibilityLabel={`${long(x.from)}: ${money(x.revenue)}`} onPress={() => setPicked(x.key)} style={{ flex: 1, justifyContent: 'flex-end' }}>
            <View style={{ height: Math.max(3, (x.revenue / top) * 130), borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: x.key === b.key ? C.gold : 'rgba(212,175,55,0.42)' }} />
          </Pressable>
        ))}
      </View>
      <Row style={{ justifyContent: 'space-between' }}><T kind="small">{short(list[0].from)}</T><T kind="small">{short(list.at(-1).to)}</T></Row>
    </Card>
  );
}

export default function Manage() {
  const { data, demo } = useStore();
  const [name, setName] = useState('today');
  const [from, to] = period(name);
  const { data: r, error, loading, again } = useLoad(() => report(from, to), [from, to, demo]);
  const [busy, once] = useBusy();
  const now = rightNow(data);
  // A bill was closed somewhere: read today's figures again, at most every 20 seconds.
  const latest = useRef(again), at = useRef(0);
  latest.current = again;
  useEffect(() => {
    if (!at.current) { at.current = Date.now(); return undefined; }
    const t = setTimeout(() => { at.current = Date.now(); latest.current(); }, Math.max(1500, at.current + 20000 - Date.now()));
    return () => clearTimeout(t);
  }, [now.bills]);
  const mine = r && r.from === from && r.to === to ? r : null;
  return (
    <Page title="Manage">
      <Card>
        <T kind="h2">Right now</T>
        <Row style={{ flexWrap: 'wrap' }}>
          <Figure label="Tables in service" value={`${now.tables}/${now.allTables}`} /><Figure label="Open bills" value={money(now.openMoney)} />
          <Figure label="Dishes to cook" value={now.dishes} /><Figure label="Drinks to make" value={now.drinks} />
          <Figure label="Waiting over 20 min" value={now.late} tint={now.late ? C.red : undefined} /><Figure label="Ready to serve" value={now.ready} tint={now.ready ? C.on : undefined} />
        </Row>
      </Card>

      <Card>
        <Go icon="restaurant-outline" title="Menu" text={now.soldOut || now.low ? `${now.soldOut} sold out · ${now.low} with 5 or fewer left` : 'Prices, stock and dishes'} to="/menu" />
        <Go icon="people-outline" title="Staff" text="Accounts, roles and PINs" to="/staff" />
        <Go icon="time-outline" title="Past orders" text="Find a closed bill" to="/past" />
        <Go icon="chatbubble-ellipses-outline" title="Message the team" text="Arrives as an alert on every version" to="/message" />
      </Card>
      <Card><Toggle label="Happy hour" text="20% off bar drinks on new orders" value={happyHour(data)} disabled={busy} onChange={(on) => once(() => setHappyHour(on))} /></Card>

      <Chips>{PERIODS.map(([id, title]) => <Chip key={id} title={title} on={name === id} onPress={() => setName(id)} />)}</Chips>
      {error && !mine ? <Card><T>{error}</T><Btn small tone="glass" title="Try again" onPress={again} /></Card> : null}
      {!mine && !error ? <Card><T kind="small">Loading the figures…</T></Card> : null}
      {mine ? (
        <View style={{ gap: 14, opacity: loading ? 0.7 : 1 }}>
          <Card>
            <Row style={{ flexWrap: 'wrap' }}>
              <Figure big label={from === to ? long(from) : `${short(from)} to ${short(to)}`} value={money(mine.revenue)} />
              <Figure label="Bills" value={mine.bills} /><Figure label="Average bill" value={money(mine.bills ? mine.revenue / mine.bills : 0)} />
              <Figure label="Tips" value={money(mine.tips)} /><Figure label="Discounts" value={money(mine.discounts)} />
            </Row>
          </Card>
          {mine.days.length > 1 ? <Revenue key={from} days={mine.days} /> : null}
          <Lines title="Best sellers" rows={mine.items.map((i) => [i.name, i.name, `${i.qty} sold`, money(i.revenue)])} />
          <Lines title="Waiters" rows={mine.staff.map((p) => [p.id || 'none', p.name, `${p.bills} ${p.bills === 1 ? 'bill' : 'bills'} · ${money(p.tips)} tips`, money(p.revenue)])} />
          <Lines title="Kitchen, bar and payments" rows={[
            ...Object.entries(mine.stations).map(([k, v]) => ['s' + k, k === 'bar' ? 'Bar' : 'Kitchen', '', money(v)]),
            ...Object.entries(mine.payments).map(([k, v]) => ['p' + k, `Paid by ${k}`, '', money(v)])]} />
          <Lines title="Bookings" rows={mine.bookings.total ? [['b', `${mine.bookings.total} bookings`, `${mine.bookings.noShow} no-shows · ${mine.bookings.cancelled} cancelled`, `${mine.bookings.guests} guests`]] : []} />
        </View>
      ) : null}

    </Page>
  );
}
