import { useState } from 'react';
import { View } from 'react-native';
import { receivers, sendMessage } from '../core/rules.mjs';
import { act, toast, uid, useStore } from '../core/store';
import { Btn, Chip, Field, goBack, Sheet, T, useBusy, Wrap } from '../ui/kit';

const GROUPS = [['all', 'Everyone'], ['server', 'Waiters'], ['kitchen', 'Kitchen'], ['bar', 'Bar']];

export default function Message() {
  const { data, me } = useStore();
  const [to, setTo] = useState('all');
  const [text, setText] = useState('');
  const [key] = useState(uid);
  const [busy, once] = useBusy();
  const people = me ? receivers(data, me, to) : [];
  const send = () => once(() => act(sendMessage, to, text, key)).then((ok) => { if (ok) { toast(`Sent to ${people.length === 1 ? people[0].name : people.length + ' people'}`, 'good'); goBack(); } });
  return (
    <Sheet title="Message" sub="Arrives as an alert, on the phone and on the web" footer={<Btn title={people.length === 1 ? `Send to ${people[0].name}` : `Send to ${people.length} people`} busy={busy} disabled={!text.trim() || !people.length} onPress={send} />}>
      <Field label="Message" value={text} onChangeText={setText} autoCapitalize="sentences" maxLength={300} />
      <Wrap>{GROUPS.map(([id, title]) => <Chip key={id} title={title} on={to === id} onPress={() => setTo(id)} />)}</Wrap>
      <View style={{ gap: 8 }}><T kind="small">Or one person</T><Wrap>{data.staff.filter((p) => !p.off && p.id !== me?.id).map((p) => <Chip key={p.id} title={p.name} on={to === p.id} onPress={() => setTo(p.id)} />)}</Wrap></View>
    </Sheet>
  );
}
