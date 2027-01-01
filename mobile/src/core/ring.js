// The ring itself, and what this phone should ring for (kept on this phone only).
import 'expo-sqlite/localStorage/install';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';

const KEY = 'restobar-ring';
// awake: null means "as usual for the job": on in the kitchen and at the bar.
let saved = { ring: true, everything: true, awake: null };
try { saved = { ...saved, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* keep the usual settings */ }
export const prefs = () => saved;
export function setPref(name, value) {
  saved = { ...saved, [name]: value };
  try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* valid until the app closes */ }
  return saved;
}

let player = null, timer = null, ringing = false;
async function play(loop) {
  try {
    // Kitchens are loud and phones are often muted, so it is heard in silent mode too. Music keeps playing, only quieter.
    await setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'duckOthers', shouldPlayInBackground: false, allowsRecording: false });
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
  if (ringing) return;
  ringing = true;
  play(true);
  timer = setInterval(() => {
    shake();
    // Coming back from a phone call or another app stops the sound: start it again.
    if (player && !player.playing) play(true);
  }, 1500);
}
export function stopRinging() {
  if (!ringing) return;
  ringing = false;
  clearInterval(timer);
  try { player?.pause(); } catch { /* already quiet */ }
}
