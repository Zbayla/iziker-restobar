import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { toggleWord } from '../../core/cart.mjs';
import { editItem, MAX_QTY, QUICK_NOTES, tableOf, voidItem } from '../../core/rules.mjs';
import { act, toast, uid, useStore } from '../../core/store';
import { Btn, Chip, Empty, Field, goBack, Row, Sheet, Stepper, T, useBusy, Wrap } from '../../ui/kit';

export default function Item() {
  const { id } = useLocalSearchParams();
  const { data } = useStore();
  const item = data.items.find((i) => i.id === id);
  const [qty, setQty] = useState(item ? item.qty : 1);
  const [note, setNote] = useState(item ? item.note || '' : '');
  const [removed, setRemoved] = useState(item ? item.removed || [] : []);
  const [sure, setSure] = useState(false);
  const [busy, once] = useBusy();
  if (!item || !['received', 'preparing'].includes(item.status)) return <Sheet title="Change"><Empty icon="checkmark-circle-outline" title="Too late to change" text="This item is already finished." /></Sheet>;
  const started = item.status === 'preparing';
  const ingredients = (data.menu.find((m) => m.id === item.menuId) || {}).ingredients || [];
  const done = (text) => (ok) => { if (ok) { toast(text, 'good'); goBack(); } };
  return (
    <Sheet title={item.name} sub={`${(tableOf(data, item.tableId) || {}).label || ''} · ${started ? 'Being prepared: you can only reduce it' : 'Not started yet'}`}
      footer={<>
        <Btn title="Save the change" busy={busy} onPress={() => once(() => act(editItem, id, { qty, note, removed }, uid())).then(done('Changed. The team has been told.'))} />
        <Btn tone="danger" title={sure ? 'Tap again to remove it' : 'Remove from the order'} disabled={busy} onPress={() => (sure ? once(() => act(voidItem, id, uid())).then(done('Removed. The team has been told.')) : setSure(true))} />
      </>}>
      <Row style={{ justifyContent: 'center', paddingVertical: 8 }}><Stepper what={item.name} value={qty} max={started ? item.qty : MAX_QTY} onChange={setQty} /></Row>
      {ingredients.length ? <View style={{ gap: 8 }}><T kind="small">Leave out</T><Wrap>{ingredients.map((x) => <Chip key={x} title={x} on={removed.includes(x)} strike={removed.includes(x)} onPress={() => setRemoved(removed.includes(x) ? removed.filter((y) => y !== x) : [...removed, x])} />)}</Wrap></View> : null}
      <Wrap>{QUICK_NOTES.map((n) => <Chip key={n} title={n} on={note.split(', ').includes(n)} onPress={() => setNote(toggleWord(note, n).slice(0, 120))} />)}</Wrap>
      <Field label="Note" maxLength={120} placeholder="Allergy, extras" value={note} onChangeText={setNote} />
    </Sheet>
  );
}
