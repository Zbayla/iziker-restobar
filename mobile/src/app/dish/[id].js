import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { categories, removeDish, saveDish } from '../../core/rules.mjs';
import { act, toast, uid, useStore } from '../../core/store';
import { ask, Btn, Chip, Empty, Field, goBack, Sheet, T, Toggle, useBusy, Wrap } from '../../ui/kit';

export default function Dish() {
  const { id } = useLocalSearchParams();
  const { data } = useStore();
  const m = id === 'new' ? null : data.menu.find((x) => x.id === id);
  const [d, setD] = useState(() => ({
    id: m ? m.id : '', name: m ? m.name : '', category: m ? m.category : '', station: m ? m.station : 'kitchen', price: m ? String(m.price) : '', stock: m && m.stock != null ? String(m.stock) : '',
    description: (m && m.description) || '', ingredients: ((m && m.ingredients) || []).join(', '), soldOut: !!(m && m.soldOut),
  }));
  const [key] = useState(uid);
  const [busy, once] = useBusy();
  const put = (more) => setD((old) => ({ ...old, ...more }));
  if (id !== 'new' && !m) return <Sheet title="Menu item"><Empty icon="restaurant-outline" title="This item was removed" text="Someone took it off the menu." /></Sheet>;
  const done = (job, text) => once(job).then((ok) => { if (ok) { toast(text, 'good'); goBack(); } });
  return (
    <Sheet title={m ? m.name : 'New item'} footer={<Btn title={m ? 'Save changes' : 'Add to the menu'} busy={busy} onPress={() => done(() => act(saveDish, d, key), m ? 'Saved on every device' : `${d.name.trim()} is on the menu`)} />}>
      <Field label="Name" value={d.name} onChangeText={(name) => put({ name })} autoCapitalize="sentences" maxLength={80} />
      <Field label="Category" value={d.category} onChangeText={(category) => put({ category })} autoCapitalize="sentences" maxLength={40} />
      <Wrap>{categories(data).map((c) => <Chip key={c} title={c} on={d.category === c} onPress={() => put({ category: c })} />)}</Wrap>
      <View style={{ gap: 8 }}><T kind="small">Made by</T><Wrap><Chip title="Kitchen" on={d.station === 'kitchen'} onPress={() => put({ station: 'kitchen' })} /><Chip title="Bar" on={d.station === 'bar'} onPress={() => put({ station: 'bar' })} /></Wrap></View>
      <Field label="Price in euros" value={d.price} onChangeText={(price) => put({ price })} keyboardType="decimal-pad" placeholder="12.50" />
      <Field label="Stock left (empty: not counted)" value={d.stock} onChangeText={(stock) => put({ stock })} keyboardType="number-pad" />
      <Field label="Ingredients guests can leave out, with commas" value={d.ingredients} onChangeText={(ingredients) => put({ ingredients })} autoCapitalize="sentences" />
      <Field label="Description" value={d.description} onChangeText={(description) => put({ description })} maxLength={300} />
      <Toggle label="Available" text="Switch off when it is sold out" value={!d.soldOut} onChange={(on) => put({ soldOut: !on })} />
      {m ? <Btn tone="danger" title="Remove from the menu" disabled={busy} onPress={() => ask(`Remove ${m.name}?`, 'Waiters can no longer order it. Past orders stay as they are.', 'Remove', () => done(() => act(removeDish, m.id), `${m.name} was removed`))} /> : null}
    </Sheet>
  );
}
