import { useEffect } from 'react';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useStore } from '../core/store';

// A sleeping phone cannot ring, so the kitchen and bar screens stay on unless somebody switches that off.
export function useScreenOn() {
  const { me, prefs } = useStore();
  const on = !!me && (prefs.awake ?? ['kitchen', 'bar'].includes(me.role));
  useEffect(() => {
    if (!on) return undefined;
    activateKeepAwakeAsync('restobar').catch(() => {});
    return () => { deactivateKeepAwake('restobar').catch(() => {}); };
  }, [on]);
}
