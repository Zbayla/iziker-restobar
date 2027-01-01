import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { ROLE_LABEL } from '../core/rules.mjs';
import { useStore } from '../core/store';
import { BackPage } from '../ui/back';
import { Badge, Card, Icon, Round, Row, T } from '../ui/kit';
import { C } from '../ui/theme';

export default function Staff() {
  const { data, me } = useStore();
  return (
    <BackPage title="Staff" sub={`${data.staff.length} accounts`} action={<Round gold icon="person-add-outline" label="New account" onPress={() => router.push('/person')} />}>
      {['admin', 'server', 'kitchen', 'bar'].map((role) => [role, data.staff.filter((p) => p.role === role)]).filter(([, list]) => list.length).map(([role, list]) => (
        <Card key={role}><T kind="h2">{{ admin: 'Admins', server: 'Waiters' }[role] || ROLE_LABEL[role]}</T>
          {list.map((p) => (
            <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`${p.name}${p.off ? ', locked' : ''}`} onPress={() => router.push({ pathname: '/person', params: { id: p.id } })} style={({ pressed }) => pressed && { opacity: 0.6 }}>
              <Row style={{ minHeight: 48 }}><View style={{ flex: 1 }}><T kind="bold" color={p.off ? C.ash : C.off}>{p.name}{p.id === me?.id ? ' (you)' : ''}</T></View>{p.off ? <Badge title="Locked" color={C.red} /> : null}<Icon name="chevron-forward" size={18} color={C.ash} /></Row>
            </Pressable>
          ))}
        </Card>
      ))}
    </BackPage>
  );
}
