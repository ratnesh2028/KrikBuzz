// `nextIndex` is the index of the first delivery not yet bowled in `script`.
// Returns the single over fans may predict right now.
export function findOpenOver(script, cycle, nextIndex) {
  if (!script.length) return { cycle, innings: 1, over: 1 };
  if (nextIndex <= 0) {
    return { cycle, innings: script[0].innings, over: script[0].over };
  }
  if (nextIndex >= script.length) return { cycle: cycle + 1, innings: 1, over: 1 };

  const next = script[nextIndex];
  const prev = script[nextIndex - 1];
  if (prev.innings !== next.innings || prev.over !== next.over) {
    // The previous over is finished, so the next one is open.
    return { cycle, innings: next.innings, over: next.over };
  }

  // A new over has already started: open the one after it.
  let i = nextIndex;
  while (i < script.length && script[i].innings === next.innings && script[i].over === next.over) i += 1;
  if (i >= script.length) return { cycle: cycle + 1, innings: 1, over: 1 };
  return { cycle, innings: script[i].innings, over: script[i].over };
}

export const overKey = (cycle, innings, over) => `${cycle}:${innings}:${over}`;

export function targetFromScript(script) {
  const first = script.filter((d) => d.innings === 1);
  if (!first.length) return null;
  return first.reduce((sum, d) => sum + d.runs + d.extras, 0) + 1;
}

export function overIsComplete(script, index) {
  const d = script[index];
  if (!d) return false;
  const next = script[index + 1];
  return !next || next.innings !== d.innings || next.over !== d.over;
}

export function isOverStart(script, index) {
  const d = script[index];
  const prev = index > 0 ? script[index - 1] : null;
  return !prev || prev.innings !== d.innings || prev.over !== d.over;
}
