import { Category, Language, Tool } from '../types';

function setMetaContent(selector: string, content: string) {
  const el = document.querySelector(selector);
  if (el) {
    el.setAttribute('content', content);
  }
}

function setLinkHref(selector: string, href: string) {
  const el = document.querySelector(selector);
  if (el) {
    el.setAttribute('href', href);
  }
}

export function updateSeoMeta({
  language,
  activeTool,
  activeCategory,
}: {
  language: Language;
  activeTool: Tool | null;
  activeCategory: Category | undefined;
}) {
  const isSo = language === 'so';
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://somali-super-tool.vercel.app';
  const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';

  let title: string;
  let description: string;
  let canonicalUrl = `${origin}${pathname}`;

  if (activeTool) {
    const toolName = isSo ? activeTool.nameSo : activeTool.nameEn;
    const toolDesc = isSo ? activeTool.descriptionSo : activeTool.descriptionEn;
    title = `${toolName} — Somali Super Toolkit`;
    description = `${toolDesc} ${isSo ? 'Bilaash, fudud, kuna shaqeeya offline.' : 'Free, fast, and works offline.'}`;
    canonicalUrl = `${origin}${pathname}?tool=${encodeURIComponent(activeTool.id)}`;
  } else if (activeCategory) {
    const catLabel = isSo ? activeCategory.labelSo : activeCategory.labelEn;
    const catDesc = isSo ? activeCategory.descriptionSo : activeCategory.descriptionEn;
    title = `${catLabel} — Somali Super Toolkit`;
    description = `${catDesc} ${isSo ? 'Qalab bilaash ah oo u furan qof kasta.' : 'Free tools accessible to everyone.'}`;
    canonicalUrl = `${origin}${pathname}?category=${encodeURIComponent(activeCategory.id)}`;
  } else {
    title = isSo
      ? 'Somali Super Toolkit — Qalabkaaga Maalinlaha oo Bilaash ah'
      : 'Somali Super Toolkit — Free Daily Utility & Business Tools';
    description = isSo
      ? 'Isticmaal 37 qalab oo bilaash ah: Xisaabiyaha Sakada, GPA, Lacagaha, Qaansheegta, Salaadaha, CV-ga, iyo Caafimaadka. Fudud, ammaan ah, kuna shaqeeya offline.'
      : 'Use 37 free Somali utility tools: Zakat & GPA Calculators, Currency Converter, Invoice Maker, Prayer Times, CV Builder, and Health Trackers. Fast and offline-ready.';
  }

  document.title = title;
  setMetaContent('meta[name="description"]', description);
  setMetaContent('meta[property="og:title"]', title);
  setMetaContent('meta[property="og:description"]', description);
  setMetaContent('meta[property="og:url"]', canonicalUrl);
  setMetaContent('meta[name="twitter:title"]', title);
  setMetaContent('meta[name="twitter:description"]', description);
  setLinkHref('link[rel="canonical"]', canonicalUrl);
}
