import { useEffect } from 'react';
import { router } from 'expo-router';
import { ROLE_TABS } from '../core/rules.mjs';
import { useStore } from '../core/store';

// Sends each person to their own first screen. It waits one beat, because right after signing in
// the router still treats the staff screens as locked and would ignore the move.
export default function Index() {
  const { me } = useStore();
  const to = me ? '/' + ROLE_TABS[me.role][0] : '/sign-in';
  useEffect(() => { const t = setTimeout(() => router.replace(to), 0); return () => clearTimeout(t); }, [to]);
  return null;
}
