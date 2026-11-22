import { getCollection, type CollectionEntry } from "astro:content";

// Sélection automatique du bloc « À lire aussi » en bas de chaque article.
// Principe : on choisit les articles les plus proches par le sujet (même `theme`,
// tags en commun), en privilégiant ceux qui ne sont pas déjà cités dans le texte,
// pour que chaque article reçoive des liens depuis ses voisins thématiques.

type Article =
  | CollectionEntry<"avant-de-partir">
  | CollectionEntry<"sante">
  | CollectionEntry<"equipement">;

export interface RelatedItem {
  title: string;
  href: string;
  category: string;
  promo?: string;
}

const URL_PREFIX: Record<string, string> = {
  "avant-de-partir": "avant-de-partir",
  sante: "sante-bien-etre",
  equipement: "equipement",
};

// Mots trop courants pour indiquer une vraie proximité de sujet
const STOP_WORDS = new Set([
  "le", "la", "les", "de", "des", "du", "un", "une", "et", "en", "au", "aux", "pour",
  "son", "sa", "ses", "votre", "vos", "quel", "quelle", "quels", "quelles", "comment",
  "faut", "il", "mettre", "peut", "avec", "sur", "ce", "que", "qui", "est", "pas",
  "plus", "sans", "dans", "par", "ou", "quand", "trop", "mon", "faire", "savoir",
  "chien", "randonnee", "comparatif", "meilleur", "meilleure", "2026", "equipement",
  "sante", "choix", "choisir", "accessoire", "securite", "prevention", "bien", "etre",
]);

// Articles de base proposés quand une page n'a pas assez de voisins thématiques
const FALLBACK_HREFS = [
  "/avant-de-partir/premiere-randonnee-avec-son-chien/",
  "/avant-de-partir/distance-chien-randonnee/",
  "/sante-bien-etre/hydratation-chien-randonnee/",
  "/avant-de-partir/legislation-zones-autorisees/",
];

const SCORE_SAME_THEME = 4;
const SCORE_PER_SHARED_WORD = 1;
const MIN_SCORE = 1;
const SCORE_SAME_CATEGORY = 0.25;
const PENALTY_ALREADY_LINKED = 0.5;

// Mots-clés d'un article : ceux de ses tags et de son titre, sans accents ni pluriel
function keywords(article: Article): Set<string> {
  const text = [...article.data.tags, article.data.title].join(" ");
  const words = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9]+/)
    .map((w) => (w.length > 3 ? w.replace(/[sx]$/, "") : w))
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w));
  return new Set(words);
}

export function articleHref(article: Article): string {
  return `/${URL_PREFIX[article.data.category]}/${article.id}/`;
}

let cache: Article[] | null = null;

async function allArticles(): Promise<Article[]> {
  if (!cache) {
    const [a, s, e] = await Promise.all([
      getCollection("avant-de-partir"),
      getCollection("sante"),
      getCollection("equipement"),
    ]);
    cache = [...a, ...s, ...e];
  }
  return cache;
}

export async function getRelatedArticles(current: Article, count = 3): Promise<RelatedItem[]> {
  const articles = await allArticles();
  const currentHref = articleHref(current);
  const currentWords = keywords(current);
  const body = current.body ?? "";

  const scored = articles
    .filter((a) => articleHref(a) !== currentHref)
    .map((a) => {
      let score = 0;
      if (current.data.theme && a.data.theme === current.data.theme) score += SCORE_SAME_THEME;
      for (const word of keywords(a)) if (currentWords.has(word)) score += SCORE_PER_SHARED_WORD;
      if (score > 0 && a.data.category === current.data.category) score += SCORE_SAME_CATEGORY;
      const href = articleHref(a);
      if (body.includes(href) || body.includes(href.slice(0, -1) + ")")) score -= PENALTY_ALREADY_LINKED;
      return { a, href, score };
    })
    // À score égal, l'article le plus récent passe devant (aide les nouvelles pages)
    .sort((x, y) => y.score - x.score || y.a.data.publishDate.getTime() - x.a.data.publishDate.getTime());

  // On garde d'abord les articles réellement proches ; à défaut, on complète
  // avec les articles de base du site.
  const picked = scored.filter((s) => s.score >= MIN_SCORE).slice(0, count);
  for (const href of FALLBACK_HREFS) {
    if (picked.length >= count) break;
    const entry = scored.find((s) => s.href === href);
    if (entry && !picked.includes(entry)) picked.push(entry);
  }

  return picked.map(({ a, href }) => ({
    title: a.data.title,
    href,
    category: a.data.category,
  }));
}
