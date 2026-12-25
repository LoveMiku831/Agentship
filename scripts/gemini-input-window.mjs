// Stage-local scheduling only. These estimates never enter budget settlement.
export function geminiInputWindow() {
  const recent = [];
  const windowMs = 60_000;
  const target = 210_000;
  return function reserve(now, bytes) {
    while (recent.length && now - recent[0].at >= windowMs) recent.shift();
    const last = recent.at(-1);
    if (last && now - last.at < 5000) return { wait: last.at + 5000 - now };

    const tokens = Math.max(1, Math.ceil(bytes / 2));
    const used = recent.reduce((sum, entry) => sum + entry.tokens, 0);
    // An oversized estimate gets an empty window to itself. All provider,
    // request size and stage limits still apply.
    if (recent.length && used + tokens > target) {
      return { wait: recent[0].at + windowMs - now };
    }
    const entry = { at: now, tokens };
    recent.push(entry);
    return {
      wait: 0,
      observe(input) {
        if (Number.isSafeInteger(input) && input > 0) entry.tokens = input;
      }
    };
  };
}
