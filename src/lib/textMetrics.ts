export function estimateTextWidth(text: string, fontSize: number): number {
  let w = 0;
  for (const ch of text) {
    if (/[\u3000-\u9fff\uff00-\uffef]/.test(ch)) {
      w += fontSize * 1.08;
    } else if (/[MW@#%&A-Z_]/.test(ch)) {
      w += fontSize * 0.84;
    } else if (/[ijlItf.,:;!|/ ]/.test(ch)) {
      w += fontSize * 0.44;
    } else {
      w += fontSize * 0.68;
    }
  }
  return w;
}
