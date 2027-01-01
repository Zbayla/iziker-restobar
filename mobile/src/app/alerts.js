import { useEffect, useState } from 'react';
import { myNotes, readNotes } from '../core/rules.mjs';
import { act, useStore } from '../core/store';
import { Empty, Row, Sheet, T } from '../ui/kit';
import { C } from '../ui/theme';

export default function Alerts() {
  const { data, me } = useStore();
  const notes = me ? myNotes(data, me).slice(0, 60) : [];
  const [fresh] = useState(() => new Set(notes.filter((n) => !n.read).map((n) => n.id)));
  const unread = notes.some((n) => !n.read);
  useEffect(() => { if (unread) act(readNotes); }, [unread]);
  return (
    <Sheet title="Alerts">
      {notes.map((n) => <Row key={n.id} style={{ alignItems: 'flex-start', paddingVertical: 8, borderBottomWidth: 1, borderColor: C.hair }}><T kind="small" style={{ width: 46, lineHeight: 22 }}>{n.t}</T><T kind={fresh.has(n.id) ? 'bold' : 'text'} color={fresh.has(n.id) ? C.off : C.ash} style={{ flex: 1 }}>{n.msg}</T></Row>)}
      {!notes.length ? <Empty icon="notifications-outline" title="No alerts" text="Ready dishes and order changes appear here." /> : null}
    </Sheet>
  );
}
