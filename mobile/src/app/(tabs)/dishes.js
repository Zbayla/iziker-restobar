import { useState } from 'react';
import { View } from 'react-native';
import { categories, money } from '../../core/rules.mjs';
import { useStore } from '../../core/store';
import { Badge, Card, Chip, Chips, Empty, Field, Page, Row, T } from '../../ui/kit';
import { C } from '../../ui/theme';

// The menu to look things up in: what is in a dish, and whether it can still be ordered. Only admins change it.
export default function Dishes() {
  const { data, me } = useStore();
  const [from, setFrom] = useState(me?.role === 'bar' ? 'bar' : 'kitchen');
  const [cat, setCat] = useState('');
  const [text, setText] = useState('');
  const q = text.trim().toLowerCase();
  const mine = data.menu.filter((m) => from === 'all' || m.station === from);
  const groups = categories({ menu: mine }).filter((c) => !cat || c === cat).map((c) => [c, mine
    .filter((m) => m.category === c && (!q || [m.name, m.description, ...(m.ingredients || [])].some((x) => (x || '').toLowerCase().includes(q))))
    .sort((a, b) => (a.sort || 0) - (b.sort || 0) || a.name.localeCompare(b.name))]).filter(([, list]) => list.length);
  const pick = (value) => { setFrom(value); setCat(''); };
  return (
    <Page title="Menu">
      <Chips><Chip title="Kitchen" on={from === 'kitchen'} onPress={() => pick('kitchen')} /><Chip title="Bar" on={from === 'bar'} onPress={() => pick('bar')} /><Chip title="Everything" on={from === 'all'} onPress={() => pick('all')} /></Chips>
      <Field placeholder="Dish or ingredient" value={text} onChangeText={setText} autoCorrect={false} />
      <Chips><Chip title="All" on={!cat} onPress={() => setCat('')} />{categories({ menu: mine }).map((c) => <Chip key={c} title={c} on={cat === c} onPress={() => setCat(c)} />)}</Chips>
      {groups.map(([c, list]) => (
        <View key={c} style={{ gap: 10 }}><T kind="h2" accessibilityRole="header">{c}</T>
          {list.map((m) => (
            <Card key={m.id}>
              <Row><T kind="bold" style={{ flex: 1 }} color={m.soldOut ? C.ash : C.off}>{m.name}</T>
                {m.soldOut ? <Badge title="Sold out" color={C.red} /> : m.stock != null ? <Badge title={`${m.stock} left`} color={m.stock <= 5 ? C.red : C.ash} /> : null}<T kind="bold" color={C.gold}>{money(m.price)}</T></Row>
              {m.description ? <T kind="small">{m.description.trim()}</T> : null}
              {(m.ingredients || []).length ? <T>{m.ingredients.join(', ')}</T> : null}
            </Card>
          ))}
        </View>
      ))}
      {!groups.length ? <Empty icon="book-outline" title={data.menu.length ? 'Nothing found' : 'The menu is empty'} text={data.menu.length ? 'Try another word or category.' : 'An admin can add dishes.'} /> : null}
    </Page>
  );
}
