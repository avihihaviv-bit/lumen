/** Does an English sentence use the word, also with a regular ending (play → plays, played, playing)? "good" is not "go". */
export function usesWord(sentence: string, word: string) {
  const w = word.toLowerCase().trim();
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const forms = [`${esc(w)}(?:s|es|d|ed|ing|r|er|ers|st|est|ly|ment|'s)?`];
  if (/[^aeiou]y$/.test(w)) forms.push(`${esc(w.slice(0, -1))}i(?:es|ed|er|ers|est|ly)`);
  if (/e$/.test(w)) forms.push(`${esc(w.slice(0, -1))}(?:ing|able)`);
  if (/[aeiou][b-df-hj-np-tvz]$/.test(w)) forms.push(`${esc(w)}${esc(w.slice(-1))}(?:ed|ing|er|ers|est)`);
  return new RegExp(`(?:^|[^a-z])(?:${forms.join("|")})(?![a-z])`, "i").test(sentence.replace(/[’‘]/g, "'"));
}
