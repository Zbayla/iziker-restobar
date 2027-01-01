// The ring itself, and what this phone should ring for (kept on this phone only).
import 'expo-sqlite/localStorage/install';
import { Platform } from 'react-native';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';

const KEY = 'restobar-ring';
// locked: keep listening and ring while the phone is locked or another app is open.
// awake: null means "as usual for the job": on in the kitchen and at the bar.
let saved = { ring: true, everything: true, locked: true, awake: null };
try { saved = { ...saved, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* keep the usual settings */ }
export const prefs = () => saved;
export function setPref(name, value) {
  saved = { ...saved, [name]: value };
  try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* valid until the app closes */ }
  return saved;
}

// Heard in silent mode too, because kitchens are loud and phones are often muted. Music keeps playing.
const soundMode = () => setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers', shouldPlayInBackground: duty, allowsRecording: false });

/* ---------- on duty: listening while the phone is locked ---------- */

// iOS stops an app soon after the phone is locked, unless it is playing sound. So while somebody is on duty the app plays
// one nobody can hear. If iOS closes the app all the same, a message that was set in advance says so.
const STOPPED = 'restobar-stopped', STOPPED_AFTER = 240;
let duty = false, quiet = null, watch = null, beat = 0;
const phone = Platform.OS !== 'web';
const notes = () => require('expo-notifications');
const warnIfStopped = () => notes().scheduleNotificationAsync({
  identifier: STOPPED,
  content: { title: 'Restobar is not listening', body: 'Open the app, or you will not hear new orders.', sound: true },
  trigger: { type: 'timeInterval', seconds: STOPPED_AFTER },
}).catch(() => {});
async function keepListening() {
  try {
    await soundMode();
    if (!duty) return;
    if (!quiet) { quiet = createAudioPlayer(require('../../assets/quiet.wav'), { keepAudioSessionActive: true }); quiet.loop = true; }
    quiet.play();
  } catch { /* tried again in a moment */ }
}
export const onDuty = () => duty;
export async function setDuty(on) {
  if (!phone || on === duty) return;
  duty = on;
  clearInterval(watch);
  if (!on) {
    try { quiet?.remove(); } catch { /* already gone */ }
    quiet = null;
    soundMode().catch(() => {});
    notes().cancelScheduledNotificationAsync(STOPPED).catch(() => {});
    return;
  }
  keepListening();
  beat = 0;
  // A phone call or unplugged headphones stop every sound: start again.
  watch = setInterval(() => { if (!quiet || !quiet.playing) keepListening(); beat += 1; if (beat % 20 === 0) warnIfStopped(); }, 3000);
  try { await notes().requestPermissionsAsync(); } catch { /* it still rings, only without text on the lock screen */ }
  if (duty) warnIfStopped();
}
// Text on the lock screen. iOS shows it only while the app is not open; the app rings by itself.
export function lockScreen(text) {
  if (phone && duty) notes().scheduleNotificationAsync({ identifier: 'restobar-alert', content: { title: 'Restobar', body: text }, trigger: null }).catch(() => {});
}
const clearLockScreen = () => { if (phone) notes().dismissNotificationAsync('restobar-alert').catch(() => {}); };

/* ---------- ringing ---------- */

const LONGEST = 180000; // a phone forgotten in a locker goes quiet after three minutes; the alert stays on its screen
let player = null, timer = null, ringing = false, began = 0;
async function play(loop) {
  try {
    await soundMode();
    if (loop && !ringing) return;
    if (!player) player = createAudioPlayer(require('../../assets/ring.wav'));
    else await player.seekTo(0);
    player.loop = loop;
    if (loop && !ringing) return;
    player.play();
  } catch { /* a silent phone must never stop the work on the screen */ }
}
export const chime = () => { if (!ringing) play(false); };
export function startRinging(shake) {
  // Another order while it rings: the three minutes start again.
  began = Date.now();
  if (ringing) return;
  ringing = true;
  play(true);
  timer = setInterval(() => {
    if (Date.now() - began > LONGEST) return silence();
    shake();
    // Coming back from a phone call or another app stops the sound: start it again.
    if (player && !player.playing) play(true);
    return undefined;
  }, 1500);
}
function silence() {
  if (!ringing) return;
  ringing = false;
  clearInterval(timer);
  try { player?.pause(); } catch { /* already quiet */ }
}
export function stopRinging() { silence(); clearLockScreen(); }
