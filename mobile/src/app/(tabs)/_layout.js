import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ACTIVE, ROLE_TABS } from '../../core/rules.mjs';
import { useStore } from '../../core/store';
import { Icon } from '../../ui/kit';
import { C, F } from '../../ui/theme';

const TABS = [['manage', 'Manage', 'stats-chart'], ['floor', 'Floor', 'grid'], ['orders', 'Orders', 'receipt'], ['kitchen', 'Kitchen', 'flame'], ['bar', 'Bar', 'wine'], ['bookings', 'Bookings', 'calendar'], ['dishes', 'Menu', 'book']];

export default function TabLayout() {
  const { me, data } = useStore();
  const { bottom } = useSafeAreaInsets();
  const allowed = me ? ROLE_TABS[me.role] : [];
  const todo = (name) => {
    if (name === 'orders') return data.items.filter((i) => i.status === 'ready').length;
    if (name === 'kitchen' || name === 'bar') return data.items.filter((i) => i.station === name && ACTIVE.includes(i.status) && i.status !== 'ready').length;
    return 0;
  };
  const first = allowed[0];
  const sorted = [...TABS].sort((a, b) => (b[0] === first) - (a[0] === first));
  return (
    <Tabs screenOptions={{
      headerShown: false, tabBarActiveTintColor: C.gold, tabBarInactiveTintColor: C.ash, tabBarLabelStyle: { fontFamily: F.mid, fontSize: 11 },
      tabBarStyle: { backgroundColor: C.carbon, borderTopColor: C.hair, height: 60 + bottom, paddingTop: 4 }, sceneStyle: { backgroundColor: C.black }, tabBarBadgeStyle: { backgroundColor: C.gold, color: C.black, fontFamily: F.bold, fontSize: 11, maxWidth: 44 },
    }}>
      {sorted.map(([name, title, icon]) => (
        <Tabs.Protected key={name} guard={allowed.includes(name)}>
          <Tabs.Screen name={name} options={{ title, tabBarBadge: todo(name) > 99 ? '99+' : todo(name) || undefined, tabBarIcon: ({ color, focused }) => <Icon name={focused ? icon : icon + '-outline'} size={23} color={color} /> }} />
        </Tabs.Protected>
      ))}
    </Tabs>
  );
}
