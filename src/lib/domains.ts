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

/**
 * Vocabulaire par domaine, sans accent et en minuscules. `-` relie les mots d'une expression, une étoile finale accepte
 * toutes les terminaisons. Trois forces : un mot qui suffit à classer, un indice net, un simple indice (mot courant ou
 * souvent imagé). Une expression l'emporte toujours sur les mots qu'elle contient : « essais nucléaires » ne compte pas
 * pour « nucléaire ». La vie politique française va dans Société : Géopolitique garde les relations entre États et la
 * politique des autres pays.
 */
const WORDS: Record<Domain, [strong: string, clear: string, weak: string]> = {
  conflits: [
    "programme-nucleaire programmes-nucleaires arme-nucleaire armes-nucleaires essais-nucleaires defense-nucleaire dissuasion-nucleaire tete-nucleaire tetes-nucleaires ogive* armement* rearmement* bombardement* missile* cessez-le-feu defense-aerienne chasseur-bombardier helicoptere-de-combat avion-de-chasse avions-de-chasse aviation-de-chasse ligne-de-front sur-le-front echange-de-prisonniers porte-avions porte-avion forces-armees armee-de-terre armee-de-l-air marine-nationale ministere-des-armees ministre-des-armees attentat* terroris* djihadis* jihadis* milice* houthi* hezbollah hamas rsf armes-biologiques armes-chimiques crimes-de-guerre guerre-en guerre-contre sous-marin-nucleaire avion-espion",
    "guerre guerres drone* frappe frappes armee armees militaire* soldat* treve combats otage* rebelle* raid raids invasion assaut tirs roquette* insurge* putsch obus munitions troupes f-35 affrontements affrontement-arme civils-tues",
    "offensive attaque attaques armes arme brigade regiment* cavalerie defense front char chars menace* otan",
  ],
  geopolitique: [
    "onu nations-unies diplomat* diplomatie ambassad* geopolitique* sommet-des conseil-de-securite droit-international cour-penale-internationale cpi relations-internationales independantis* politique-etrangere visas-diplomatiques commission-europeenne union-africaine brics hcr chute-du-gouvernement crise-politique watergate cisjordanie appel-au-dialogue",
    "g7 g20 trump visite-officielle relations-avec espion* extreme-droite commission-d-enquete refugie* fbi traite alliance* pourparlers sanction* extradition* extrader kremlin maison-blanche coalition souverain* otan election* elections legislatives referendum scrutin dictat* regime exil autonomis* prisonniers-politiques souverainete annexion frontiere* parlement-europeen von-der-leyen union-europeenne dirigeants chef-d-etat xi-jinping poutine zelensky netanyahou talibans lavrov guterres",
    "macron pentagone presidentielle president* gouvernement* ministre* parlement politique politiques opposition accord vote loi lois negociation* dialogue ue sommet migra* peuple minorites repression pouvoir demission tensions",
  ],
  economie: [
    "inflation pib recession droits-de-douane guerre-commerciale accord-commercial banque-centrale banques-centrales wall-street taux-d-interet taux-directeur* pouvoir-d-achat zone-euro fmi bce faillite* taxe-fonciere impots impot fiscal* licenciement* chomage suppressions-de-postes suppressions-d-emplois marche-immobilier bourse-de actionnaire* cryptomonnaie* arret-maladie arrets-maladie tickets-restaurant*",
    "econom* croissance bourse* banque* dette budget* taxe taxes exportation* importation* entreprise* investiss* milliard* salaire* salaria* patronat usine* industri* commerce commercia* rachat rachete* bitcoin crypto* emploi* peage* retraite* billets-en-euros terres-rares tourisme low-cost consommation immobilie* automobile* constructeur* conso tarif* patron patrons privatis* actions-en-bourse",
    "marche marches fed taux dollar euro euros yuan fusion capital agricol* prix vente ventes concurrence client clients compagnie* million millions",
  ],
  energie: [
    "petrole petrolier* opep gazoduc* oleoduc* photovolta* eolien* energies-fossiles energie-nucleaire relance-du-nucleaire centrale-nucleaire centrales-nucleaires dechets-nucleaires reacteur-nucleaire reacteurs-nucleaires gaz-naturel gnl uranium edf engie orano raffinerie* megawatt* gigawatt* hydrogene crise-de-l-energie crise-energetique transition-energetique parc-solaire panneaux-solaires energies-renouvelables prix-de-l-electricite prix-du-gaz prix-du-petrole",
    "energie energies energetique* electricite gaz gazier* nucleaire baril reacteur* carburant* charbon solaire barrage-hydroelectrique",
    "electrique* batterie* ormuz biomasse granules-de-bois",
  ],
  sante: [
    "epidemi* pandemi* vaccin* cancer* ebola covid* variole cholera rougeole paludisme tuberculose bronchiolite anti-rage grippe medicament* hopital hopitaux hospices antibiotique* derembourse* sante-publique sante-mentale assurance-maladie deserts-medicaux laboratoires-d-analyses obesite diabete alzheimer",
    "sante virus maladie* oms medecin* medica* patients traitement bacterie* infirmier* soignant* samu hospitali* urgences therap* chirurgi* ultra-transformes vih sida malnutrition",
    "cerveau alcool tabac toxique* symptome* sommeil nutrition",
  ],
  climat: [
    "rechauffement changement-climatique crise-du-climat crise-climatique dereglement-climatique secheresse* inondation* ouragan* cyclone* typhon* seisme* tremblement-de-terre tremblements-de-terre tsunami* incendies incendie-de-foret feux-de-foret biodiversite co2 gaz-a-effet-de-serre cop30 cop31 cop32 canicule* deforestation eruption volcan* glissement-de-terrain glissements-de-terrain catastrophe-naturelle catastrophes-naturelles pesticide* especes-en-peril especes-menacees el-nino la-nina climatolog* peril-ecologique artificialis* eau-potable emissions-de-co2 emissions-de-gaz defense-de-l-amazonie",
    "climat climatique* pollution polluant* ecolog* environnement glacier* intemperies crue* tempete* ornitholog* oiseaux foret* luttes-pour-l-eau",
    "environnemental* espece especes emissions neige meteo amazonie incendie nature magnitude",
  ],
  technologie: [
    "intelligence-artificielle openai chatgpt anthropic nvidia semi-conducteur* cyberattaque* cybercrimin* cybersecurite ransomware rancongiciel* hacker* piratage pirates pirate fuite-de-donnees fuite-de-donnees-personnelles faille-de-securite failles-de-securite centres-de-donnees data-center* datacenter* windows iphone android smartphone* logiciel* quantique ordinateur* spacex starlink instagram whatsapp facebook tiktok siri ios llm taxis-autonomes voiture-autonome voitures-autonomes",
    "ia ai google apple microsoft meta samsung huawei tesla amazon robot* puce puces algorithme* numerique* startup* start-up nasa esa iss fusee* orbite orbita* spatial* vaisseau* reseaux-sociaux developpeurs applis appli elon-musk sam-altman 2g 5g ovnis",
    "technolog* internet satellite* application* mises-a-jour mise-a-jour cyber* innovation panne biotechnolog* videos",
  ],
  societe: [
    "explosion explosions deflagration* fusillade* usine-d-armement usine-de-munitions usine-d-explosifs usine-d-armes presidentielle-2027 elysee-2027 assemblee-nationale matignon conseil-d-etat conseil-constitutionnel securite-sociale rn lfi ps udc le-pen melenchon lisnard bardella attal edouard-philippe lecornu tondelier retailleau binet assurance-chomage code-du-travail arcom cnews lyceen* armes-a-feu arme-a-feu genocide* cocaine stupefiants narcotrafi* meurtre* feminicide* escroquerie* metoo negociations-salariales tickets-de-metro",
    "natalite accident* collision crash naufrage* deraillement proces justice tribunal juge condamne* prison cour-supreme religion* religieu* pape trafic drogue* police policier* policiere* journaliste* medias deuil corruption enquete greve sncf cinema festival ecole ecoles etudiant* villages arrestation arrete suspect ex-compagne sorcieres",
    "television musique mort morts enfants famille familles manifestation* mobilisation* television* culture livre histoire",
  ],
};

/** Expressions imagées ou trompeuses : elles ne comptent pour aucun domaine. */
const IGNORED =
  "carburant-prefere explosion-des-prix explosion-des-ventes explosion-des-cas explosion-des-couts explosion-du-nombre explosion-de-la-dette explosion-de-joie veritable-seisme seisme-politique tempete-politique ouragan-politique tempete-dans-un-verre-d-eau tempete-mediatique feu-vert guerre-des-prix guerre-des-nerfs guerre-froide guerre-mondiale front-commun fait-front font-front faire-front bras-de-fer comme-arme arme-de impulsion-electrique impulsions-electriques pistolet-electrique taser climat-de climat-social climat-politique climat-des-affaires cheval-de-troie coup-de-froid coup-de-frein coup-d-eclat images-satellite images-satellites image-satellite une-fusee en-especes trafic-des-trains trafic-ferroviaire trafic-aerien cas-de-la marche-a-suivre marche-arriere en-marche est-mort energie-du-desespoir a-la-cle pouvoirs-publics passation-du-pouvoir a-peine-au-pouvoir histoire-de-l fil-info juge-que mise-en-marche cellule-de-crise sous-le-choc etat-profond compte-a-rebours";

interface Entry { domain: Domain | null; weight: number; id: number }
const EXACT = new Map<string, Entry>();
const STEMS = new Map<string, Entry>();
let longest = 1;
let count = 0;
const learn = (words: string, domain: Domain | null, weight: number) => {
  for (const raw of words.split(/\s+/).filter(Boolean)) {
    const word = raw.replaceAll("-", " ").replace(/\*$/, "");
    (raw.endsWith("*") ? STEMS : EXACT).set(word, { domain, weight, id: count++ });
    longest = Math.max(longest, word.split(" ").length);
  }
};
for (const [id, levels] of Object.entries(WORDS) as [Domain, [string, string, string]][]) levels.forEach((words, i) => learn(words, id, [4, 2.6, 1][i]!));
learn(IGNORED, null, 0);

/** Racine la plus longue ; celle d'une expression doit contenir autant de mots que le texte comparé. */
const stem = (phrase: string, words: number): Entry | undefined => {
  const from = words === 1 ? 2 : phrase.lastIndexOf(" ") + 1;
  for (let n = phrase.length; n > from; n--) {
    const e = STEMS.get(phrase.slice(0, n));
    if (e) return e;
  }
};

/** Points de chaque domaine dans un texte. Chaque mot ne sert qu'une fois, à l'expression la plus longue qui le contient. */
function points(text: string): Map<Domain, number> {
  const words = text.split(" ");
  const seen = new Set<number>();
  const out = new Map<Domain, number>();
  for (let i = 0; i < words.length; i++) {
    for (let n = Math.min(longest, words.length - i); n > 0; n--) {
      const phrase = words.slice(i, i + n).join(" ");
      const e = EXACT.get(phrase) ?? stem(phrase, n);
      if (!e) continue;
      if (e.domain && !seen.has(e.id)) out.set(e.domain, (out.get(e.domain) ?? 0) + e.weight);
      seen.add(e.id);
      i += n - 1;
      break;
    }
  }
  return out;
}

/** Points donnés par la rubrique du flux ou de l'adresse : un mot net du titre suffit presque à la contredire. */
const PRIOR = 2.5;

/**
 * Classe un article d'après son titre, son chapô (compté au tiers, plafonné) et sa rubrique. Textes déjà passés par
 * `normalize`. `abroad` : le titre cite un autre pays que la France, donc un mot de politique y relève de la géopolitique.
 */
export function classify(title: string, summary: string, prior: Domain | null, abroad = false): Domain {
  const inTitle = points(title);
  const inSummary = points(summary);
  // Un sommet ou un ministre étranger compte plus qu'un mot courant, jamais plus qu'un mot qui suffit à classer.
  const politics = inTitle.get("geopolitique") ?? 0;
  if (abroad && politics && politics < 3.9) inTitle.set("geopolitique", Math.min(3.9, politics + 1.7));
  let best: Domain = prior ?? "societe";
  // Sans rubrique, un indice isolé du chapô ne suffit pas.
  let bestScore = prior ? PRIOR : 1.2;
  for (const { id } of DOMAINS) {
    const score = (inTitle.get(id) ?? 0) + Math.min(2.5, (inSummary.get(id) ?? 0) * 0.35) + (prior === id ? PRIOR : 0);
    if (score > bestScore) {
      bestScore = score;
      best = id;
    }
  }
  return best;
}
