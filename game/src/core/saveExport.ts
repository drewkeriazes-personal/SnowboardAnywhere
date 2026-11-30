import { DAY_KEY, PB_KEY } from '../sim/RunStats';
import { FAVORITES_KEY } from '../ui/ResortPicker';

/**
 * FEAT-417: every save the game keeps in localStorage, as one JSON file the Unity port imports (U-28).
 * The format is in docs/developer-guide.md > Save export; bump SAVE_EXPORT_VERSION when it changes.
 */
export const SAVE_EXPORT_VERSION = 1;
/** time trial bests and ghosts (sim/TimeTrial.ts, legacy `ghost:<slug>:<course>` too), Outrun bests, press bests, drop-in starts */
const PREFIXES = ['ghost:', 'outrun:', 'pressBest:', 'spawn:'];
const KEYS = [PB_KEY, DAY_KEY, FAVORITES_KEY];

/** download the save keys, values parsed (one that is not JSON stays its string), as snowboardanywhere-saves-<date>.json; returns how many */
export function downloadSaves(): number {
  const saves: Record<string, unknown> = {};
  try {
    for (const k of Object.keys(localStorage)) {
      if (!KEYS.includes(k) && !PREFIXES.some((p) => k.startsWith(p))) continue;
      const raw = localStorage.getItem(k)!;
      try { saves[k] = JSON.parse(raw); } catch { saves[k] = raw; }
    }
  } catch { /* storage blocked: nothing saved */ }
  const exported = new Date().toISOString();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ format: 'snowboardanywhere-saves', version: SAVE_EXPORT_VERSION, exported, saves })], { type: 'application/json' }));
  a.download = `snowboardanywhere-saves-${exported.slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return Object.keys(saves).length;
}
