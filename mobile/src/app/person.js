import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { ROLE_LABEL } from '../core/rules.mjs';
import { staffAction, toast, useStore } from '../core/store';
import { ask, Btn, Card, Chip, Empty, Field, goBack, Sheet, T, Toggle, useBusy, Wrap } from '../ui/kit';
import { C } from '../ui/theme';

// The PIN is only shown here, right after it was made. Nobody can look it up later.
const Pin = ({ name, pin }) => (
  <Card style={{ alignItems: 'center', paddingVertical: 24 }}><T kind="small">PIN for {name}</T><T kind="h1" selectable color={C.gold} accessibilityLabel={`PIN ${pin.split('').join(' ')}`} style={{ fontSize: 40, lineHeight: 50, letterSpacing: 6 }}>{pin}</T>
    <T kind="small" style={{ textAlign: 'center' }}>Shown once. Pass it on now; they can change it on the web in their profile.</T></Card>
);

export default function Person() {
  const { id } = useLocalSearchParams();
  const { data, me } = useStore();
  const p = id ? data.staff.find((x) => x.id === id) : null;
  const [name, setName] = useState(p ? p.name : '');
  const [role, setRole] = useState(p ? p.role : 'server');
  const [pin, setPin] = useState(null);
  const [busy, once] = useBusy();
  const self = p && p.id === me?.id;
  const run = (body, text, close) => once(() => staffAction(body)).then((r) => { if (!r) return; if (r.pin) setPin({ name: body.name || p.name, pin: r.pin }); if (text) toast(text, 'good'); if (close) goBack(); });
  if (id && !p) return <Sheet title="Account"><Empty icon="person-outline" title="This account was deleted" text="It can no longer sign in." /></Sheet>;
  const Roles = <View style={{ gap: 8 }}><T kind="small">Job</T><Wrap>{Object.entries(ROLE_LABEL).map(([key, title]) => <Chip key={key} title={title} on={role === key} disabled={!!self && key !== 'admin'} onPress={() => setRole(key)} />)}</Wrap></View>;
  if (!p) {
    return (
      <Sheet title="New account" footer={pin ? <Btn title="Done" onPress={goBack} /> : <Btn title="Create account" busy={busy} disabled={!name.trim()} onPress={() => run({ action: 'create', name: name.trim(), role })} />}>
        {pin ? <Pin {...pin} /> : <><Field label="Name" value={name} onChangeText={setName} autoCapitalize="words" autoComplete="off" maxLength={60} />{Roles}<T kind="small">They can sign in right away, on the phone and on the web.</T></>}
      </Sheet>
    );
  }
  const changed = name.trim() && (name.trim() !== p.name || role !== p.role);
  return (
    <Sheet title={p.name} sub={ROLE_LABEL[p.role]} footer={<Btn title="Save changes" busy={busy} disabled={!changed} onPress={() => run({ action: 'update', id: p.id, name: name.trim(), role }, role !== p.role ? 'Saved. The new job counts from their next sign-in.' : 'Saved', true)} />}>
      {pin ? <Pin {...pin} /> : null}
      <Field label="Name" value={name} onChangeText={setName} autoCapitalize="words" autoComplete="off" maxLength={60} />
      {Roles}
      <Btn tone="glass" icon="key-outline" title="Make a new PIN" disabled={busy} onPress={() => ask(`New PIN for ${p.name}?`, 'The old PIN stops working.', 'Make new PIN', () => run({ action: 'setpin', id: p.id }), 'Cancel')} />
      {self ? <T kind="small">You cannot lock or delete your own account.</T> : <>
        <Card><Toggle label="May sign in" text="Switch off to lock this account" value={!p.off} disabled={busy} onChange={(on) => run({ action: 'lock', id: p.id, off: !on }, on ? `${p.name} can sign in again` : `${p.name} is locked`)} /></Card>
        <Btn tone="danger" title="Delete account" disabled={busy} onPress={() => ask(`Delete ${p.name}?`, 'They can no longer sign in. Their past orders stay. This cannot be undone.', 'Delete', () => run({ action: 'delete', id: p.id }, `${p.name} was deleted`, true))} />
      </>}
    </Sheet>
  );
}
