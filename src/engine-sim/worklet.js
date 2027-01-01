// Runs a sound core (plain text of a class without imports) in an AudioWorklet; where worklets are blocked the same class runs in a ScriptProcessor.
const strip = (t) => t.replace(/export \{[^}]*\};/, '');

/** `make(text)` builds the worklet script. Resolves to true when it runs as a worklet. */
export async function addWorklet(ac, text, glue) {
  const code = `${strip(text)}\n${glue}`;
  for (const url of [() => URL.createObjectURL(new Blob([code], { type: 'text/javascript' })), () => `data:text/javascript;charset=utf-8,${encodeURIComponent(code)}`]) { try { await ac.audioWorklet.addModule(url()); return true; } catch { /* blocked here, try the next way */ } }
  return false;
}
