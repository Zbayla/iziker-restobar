import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { categories, money, setSoldOut } from '../core/rules.mjs';
import { act, useStore } from '../core/store';
import { BackPage } from '../ui/back';
import { Badge, Card, Chip, Chips, Empty, Field, Icon, Round, Row, T, Toggle } from '../ui/kit';
import { C } from '../ui/theme';

export default function Menu() {
  const { data } = useStore();
  const [text, setText] = useState('');
  const [cat, setCat] = useState('');
  const q = text.trim().toLowerCase();
  const list = data.menu.filter((m) => (!cat || m.category === cat) && (!q || m.name.toLowerCase().includes(q)))
    .sort((a, b) => a.category.localeCompare(b.category) || (a.sort || 0) - (b.sort || 0) || a.name.localeCompare(b.name));
  return (
    <BackPage title="Menu" sub={`${data.menu.length} items`} action={<Round gold icon="add" label="New item" onPress={() => router.push('/dish/new')} />}
      top={<><Field placeholder="Search the menu" value={text} onChangeText={setText} autoCorrect={false} /><Chips><Chip title="All" on={!cat} onPress={() => setCat('')} />{categories(data).map((c) => <Chip key={c} title={c} on={cat === c} onPress={() => setCat(c)} />)}</Chips></>}>
      {list.map((m) => (
        <Card key={m.id}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Change ${m.name}`} onPress={() => router.push(`/dish/${m.id}`)} style={({ pressed }) => pressed && { opacity: 0.6 }}>
            <Row><View style={{ flex: 1 }}><T kind="bold">{m.name}</T><T kind="small">{m.category} · {m.station === 'bar' ? 'Bar' : 'Kitchen'}</T></View>
              {m.stock != null ? <Badge title={`${m.stock} left`} color={m.stock <= 5 ? C.red : C.ash} /> : null}<T kind="bold" color={C.gold}>{money(m.price)}</T><Icon name="chevron-forward" size={18} color={C.ash} /></Row>
          </Pressable>
          <Toggle label={m.soldOut ? 'Sold out' : 'Available'} value={!m.soldOut} onChange={(on) => act(setSoldOut, m.id, !on)} />
        </Card>
      ))}
      {!list.length ? <Empty icon="restaurant-outline" title={data.menu.length ? 'Nothing found' : 'The menu is empty'} text={data.menu.length ? 'Try another word or category.' : 'Tap + to add the first item.'} /> : null}
    </BackPage>
  );
}
