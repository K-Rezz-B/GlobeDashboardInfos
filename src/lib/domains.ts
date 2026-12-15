import type { Domain } from "./types";

/** Ordre et couleurs fixes : palette validée pour le daltonisme dans cet ordre ; « Société » reste neutre. */
export const DOMAINS: { id: Domain; label: string; color: string }[] = [
  { id: "geopolitique", label: "Géopolitique", color: "#338ced" },
  { id: "conflits", label: "Conflits", color: "#e76624" },
  { id: "economie", label: "Économie", color: "#00a888" },
  { id: "energie", label: "Énergie", color: "#d28e05" },
  { id: "sante", label: "Santé", color: "#e24d8b" },
  { id: "climat", label: "Climat", color: "#0aac23" },
  { id: "technologie", label: "Technologie", color: "#9887ef" },
  { id: "societe", label: "Société", color: "#8e9299" },
];
export const DOMAIN = Object.fromEntries(DOMAINS.map((d) => [d.id, d])) as Record<Domain, (typeof DOMAINS)[number]>;
export const isDomain = (v: string | null): v is Domain => !!v && Object.hasOwn(DOMAIN, v);

/** Mots sans accent, en minuscules. Une étoile finale accepte toutes les terminaisons. */
const WORDS: Record<Domain, string> = {
  conflits:
    "armement* programme-nucleaire arme-nucleaire armes-nucleaires munitions armes ogive* defense-aerienne char chars guerre guerres frappe frappes bombardement* missile* drone* cessez-le-feu treve offensive armee armees soldat* militaires otage* attentat* terroris* djihadis* jihadis* combats front rebelle* milice* hezbollah hamas houthi* rsf obus raid raids invasion assaut tirs roquette* insurge* putsch",
  geopolitique:
    "independantis* autonomis* exil politique politiques presidentielle* candidat* loi lois diplomat* sommet g7 g20 onu otan ue president* ministre* election* elections scrutin vote parlement senat sanction* traite alliance ambassad* souverain* gouvernement* coalition referendum opposition chancelier kremlin maison-blanche pourparlers negociation* accord geopolitique* frontier* migra* extraditi* dissolution motion depute* trump poutine zelensky macron netanyahou demission dictat* regime brics",
  economie:
    "econom* inflation croissance bourse* marche marches banque* bce fed taux dette budget* pib recession droits-de-douane douanier* export* import* entreprise* milliard* chomage salaire* fiscal* impot* investiss* actions wall-street cac dollar euro yuan faillite usine* industri* commerce fusion rachat bitcoin crypto* emploi* licenciement* pouvoir-d-achat agricol*",
  energie:
    "energ* petrole petrolier* gaz gazier* opep nucleaire electricite electrique* baril gazoduc oleoduc eolien* solaire photovoltai* hydrogene charbon reacteur* edf carburant* raffinerie* uranium gnl ormuz megawatt* gigawatt* batterie*",
  sante:
    "sante virus epidemi* pandemi* vaccin* maladie* hopital hopitaux oms medicament* cancer* ebola grippe covid* medecin* variole cholera medica* patients traitement bacterie* rougeole paludisme infirmier*",
  climat:
    "climat* rechauffement secheresse inondation* ouragan cyclone typhon tempete* seisme* incendie* biodiversite co2 cop30 cop31 cop32 canicule* pollution deforestation eruption volcan* tsunami emissions environnement* ecolog* glacier* intemperies espece* pesticide* crue* neige glissement-de-terrain",
  technologie:
    "ia intelligence-artificielle openai chatgpt google apple microsoft nvidia meta amazon tesla spacex starlink robot* puce puces semi-conducteur* cyber* algorithme* technolog* numerique* satellite* fusee* nasa smartphone* application* tiktok logiciel* quantique startup* start-up anthropic samsung huawei data-center* datacenter* piratage internet fuite-de-donnees faille-de-securite mises-a-jour centres-de-donnees",
  societe:
    "explosion* accident* crash naufrage* deraillement meurtre* proces justice tribunal condamne* prison cour-supreme religion* pape genocide* trafic cocaine drogue* escroquerie police television* medias journaliste* deuil",
};

const RULES = (Object.entries(WORDS) as [Domain, string][]).map(([id, words]) => {
  const list = words.split(/\s+/).map((w) => w.replaceAll("-", " "));
  return { id, exact: list.filter((w) => !w.endsWith("*")), stems: list.filter((w) => w.endsWith("*")).map((w) => w.slice(0, -1)) };
});

function hits(text: string, rule: (typeof RULES)[number]): number {
  const padded = ` ${text} `;
  let n = 0;
  for (const w of rule.exact) if (padded.includes(` ${w} `)) n++;
  for (const s of rule.stems) if (padded.includes(` ${s}`)) n++;
  return n;
}

/** Classe un article : mots du titre (3 points), du chapô (1) et rubrique du flux (2,5). Textes déjà passés par `normalize`. */
export function classify(title: string, summary: string, prior: Domain | null): Domain {
  let best: Domain = prior ?? "societe";
  // Sans rubrique, un mot isolé du chapô ne suffit pas : il en faut deux, ou un dans le titre.
  let bestScore = prior ? 2.5 : 1;
  for (const rule of RULES) {
    const score = hits(title, rule) * 3 + Math.min(3, hits(summary, rule)) + (prior === rule.id ? 2.5 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = rule.id;
    }
  }
  return best;
}
