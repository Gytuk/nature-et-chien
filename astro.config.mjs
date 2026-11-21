// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import rehypeExternalLinks from 'rehype-external-links';

// Ajoute le « / » final aux liens internes des articles (/equipement/x → /equipement/x/).
// Sans lui, chaque lien passe par une redirection 301 que Bing signale comme « redirect ».
function rehypeTrailingSlash() {
  const internal = /^\/(avant-de-partir|sante-bien-etre|equipement|a-propos)(\/[^/?#.]+)?(?=[?#]|$)/;
  const visit = (node) => {
    if (node.type === 'element' && node.tagName === 'a' && typeof node.properties?.href === 'string') {
      node.properties.href = node.properties.href.replace(internal, (m) => `${m}/`);
    }
    node.children?.forEach(visit);
  };
  return (tree) => visit(tree);
}

// https://astro.build/config
export default defineConfig({
  site: 'https://nature-et-chien.fr',
  integrations: [
    sitemap({
      // Exclure les pages légales du sitemap (pas utile pour Google)
      filter: (page) =>
        !page.includes('/mentions-legales') &&
        !page.includes('/politique-confidentialite'),
    }),
  ],
  markdown: {
    rehypePlugins: [
      [rehypeExternalLinks, { target: '_blank', rel: ['noopener', 'noreferrer'] }],
      rehypeTrailingSlash,
    ],
  },
  vite: {
    plugins: [tailwindcss()]
  },
});
