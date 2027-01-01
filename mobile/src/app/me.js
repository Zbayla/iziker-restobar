import { Linking, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { ROLE_LABEL } from '../core/rules.mjs';
import { choose, signOut, startDemo, testRing, useStore } from '../core/store';
import { Btn, Card, Chip, Icon, LinkState, Row, Sheet, T, Toggle, Wrap } from '../ui/kit';
import { C } from '../ui/theme';

// The rest of the iziker family. Restobar on the web shares this app's accounts and data.
const WEB = [
  ['Restobar on the web', 'Shifts, calendar, floor plan, printing and guest book', 'https://restobar.iziker.com'],
  ['Bookings', 'Online bookings', 'https://bookings.iziker.com'],
  ['Stocki', 'Stock and deliveries', 'https://zbayla.github.io/iziker-stocki/'],
];

export default function Me() {
  const { me, demo, data, prefs } = useStore();
  const station = ['kitchen', 'bar'].includes(me?.role);
  if (!me) return null;
  return (
    <Sheet title={me.name} sub={ROLE_LABEL[me.role]}>
      <Card><LinkState /><T kind="small">{demo ? 'Sample restaurant on this phone only. Nothing is sent to your real one.' : 'Linked to restobar.iziker.com. Orders, tables and bookings are the same on the phone and on the web.'}</T></Card>
      <Card>
        <Toggle label={station ? 'Ring for new orders' : 'Ring for ready dishes'} text="Rings until you tap, also when the phone is on silent" value={prefs.ring} onChange={(on) => choose('ring', on)} />
        {me.role === 'admin' ? <Toggle label="Ring once for every order" text="New orders and ready dishes of the whole restaurant" value={prefs.ring && prefs.everything} disabled={!prefs.ring} onChange={(on) => choose('everything', on)} /> : null}
        <Toggle label="Ring while the phone is locked" text="Keeps listening in the background. Uses some battery. Sign out after your shift to stop it." value={prefs.ring && prefs.locked} disabled={!prefs.ring} onChange={(on) => choose('locked', on)} />
        <Toggle label="Keep the screen on" text="For a phone that stays on the counter" value={prefs.awake ?? station} onChange={(on) => choose('awake', on)} />
        <Btn small tone="glass" icon="volume-high-outline" title="Test the ring" onPress={() => testRing()} />
        {prefs.ring && prefs.locked ? <Btn small tone="glass" icon="lock-closed-outline" title="Test it locked, in 10 seconds" onPress={() => testRing(true)} /> : null}
      </Card>
      {demo ? null : <Card><T kind="bold">Alerts while the app is closed</T><T kind="small">This app alerts you while it is open. To get alerts on a locked phone too, open restobar.iziker.com in Safari, tap Share, then Add to Home Screen. Open it from there and switch on “Alerts when closed” in your profile menu.</T></Card>}
      {demo ? <View style={{ gap: 8 }}><T kind="small">Try another job</T><Wrap>{data.staff.map((p) => <Chip key={p.id} title={`${p.name}, ${ROLE_LABEL[p.role]}`} on={p.id === me.id} onPress={() => { startDemo(p.id); router.dismissTo('/'); }} />)}</Wrap></View> : null}
      <View style={{ gap: 8 }}><T kind="h2">Web apps</T>
        {WEB.map(([name, text, url]) => (
          <Pressable key={url} accessibilityRole="link" accessibilityLabel={`${name}. ${text}`} onPress={() => Linking.openURL(url)} style={({ pressed }) => pressed && { opacity: 0.6 }}>
            <Card><Row><View style={{ flex: 1 }}><T kind="bold">{name}</T><T kind="small">{text}</T></View><Icon name="open-outline" size={18} color={C.ash} /></Row></Card>
          </Pressable>
        ))}
      </View>
      <Btn tone="glass" title={demo ? 'Leave the sample restaurant' : 'Sign out'} onPress={signOut} />
    </Sheet>
  );
}
