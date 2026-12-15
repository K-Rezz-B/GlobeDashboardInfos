/** Minuscules, sans accent, ponctuation remplacée par une espace. */
export function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").replace(/[œŒ]/g, "oe").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", laquo: "«", raquo: "»", rsquo: "’", lsquo: "‘", hellip: "…",
  eacute: "é", egrave: "è", agrave: "à", ecirc: "ê", ccedil: "ç", ndash: "–", euro: "€", oelig: "œ",
};

const decode = (s: string) =>
  s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (all, e: string) => {
    if (e[0] !== "#") return NAMED[e.toLowerCase()] ?? all;
    const code = e[1]?.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
  });

/** Texte brut d'un champ RSS : balises retirées, entités décodées (deux passes : certains flux encodent deux fois), espaces réduites. */
export function plain(value: unknown, max = 400): string {
  const node = value && typeof value === "object" && "#text" in value ? (value as { "#text": unknown })["#text"] : value;
  let raw = typeof node === "string" ? node.slice(0, 20_000) : "";
  raw = decode(decode(raw).replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
  if (raw.length <= max) return raw;
  return raw.slice(0, raw.lastIndexOf(" ", max)).replace(/[\s,;:]+$/, "") + "…";
}

const STOP = new Set(
  "les leur leurs lui mais mes moi mon nos notre nous par pas pour que qui sans ses son sur tes toi ton une vos votre vous des dans avec aux ces cette elle est ete sont sera etre avoir ont avait fait faire plus moins tres tout tous toute toutes apres avant entre vers chez comme contre depuis pendant selon face deja encore aussi alors ainsi dont comment pourquoi quand quel quelle quels quelles ans jour jours mois annee annees deux trois quatre cinq direct video photos podcast live info infos actualite monde pays nouveau nouvelle nouveaux premier premiere dit veut peut faut vont sous cela cet the and car donc ils nest cest".split(" "),
);

/** Mots porteurs de sens, pluriel et féminin réduits. */
export function keywords(text: string): string[] {
  return normalize(text).split(" ").filter((w) => w.length > 2 && !STOP.has(w)).map((w) => (w.length > 4 ? w.replace(/(aux|es|s|x|e)$/, "") : w));
}
