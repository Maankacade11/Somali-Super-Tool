import { Category, Language, Tool } from '../types';

const DEFAULT_KEYWORDS =
  'Somali Super Toolkit, Somali Super Tool, Qalabka Soomaalida, Qalab Bilaash ah, Xisaabiyaha Sakada, Zakat Calculator Somali, Xisaabiyaha GPA, Somali Currency Converter, USD to SOS, EVC Plus USSD Builder, Invoice Generator Somali, CV Builder Somali, Jadwalka Salaadaha Soomaaliya, Hijri Date Converter, Maahmaahyada Soomaaliyeed, Somali Tech Glossary, Tasbeeh Counter, Dhaxalka Islaamka';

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

function upsertDynamicJsonLd(payload: Record<string, unknown> | null) {
  const scriptId = 'dynamic-tool-jsonld';
  let scriptEl = document.getElementById(scriptId) as HTMLScriptElement | null;

  if (!payload) {
    if (scriptEl) {
      scriptEl.remove();
    }
    return;
  }

  if (!scriptEl) {
    scriptEl = document.createElement('script');
    scriptEl.id = scriptId;
    scriptEl.type = 'application/ld+json';
    document.head.appendChild(scriptEl);
  }
  scriptEl.textContent = JSON.stringify(payload);
}

export function updateSeoMeta({
  language,
  activeTool,
  activeCategory,
  searchQuery,
}: {
  language: Language;
  activeTool: Tool | null;
  activeCategory: Category | undefined;
  searchQuery?: string;
}) {
  const isSo = language === 'so';
  const origin =
    typeof window !== 'undefined'
      ? window.location.origin
      : 'https://somali-super-tool.vercel.app';
  const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
  const homeUrl = `${origin}${pathname}`;

  let title: string;
  let description: string;
  let canonicalUrl = homeUrl;
  let soAlternateUrl = `${homeUrl}?lang=so`;
  let enAlternateUrl = `${homeUrl}?lang=en`;
  let xDefaultUrl = homeUrl;
  let keywords = DEFAULT_KEYWORDS;
  let robotsDirective =
    'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';

  if (activeTool) {
    const toolName = isSo ? activeTool.nameSo : activeTool.nameEn;
    const toolDesc = isSo ? activeTool.descriptionSo : activeTool.descriptionEn;
    const catLabel = activeCategory
      ? isSo
        ? activeCategory.labelSo
        : activeCategory.labelEn
      : isSo
      ? 'Qalabka'
      : 'Tools';

    title = `${toolName} — Somali Super Toolkit`;
    description = `${toolDesc} ${
      isSo ? 'Bilaash, fudud, kuna shaqeeya offline.' : 'Free, fast, and works offline.'
    }`;
    const encodedId = encodeURIComponent(activeTool.id);
    canonicalUrl = `${homeUrl}?tool=${encodedId}`;
    soAlternateUrl = `${homeUrl}?tool=${encodedId}&lang=so`;
    enAlternateUrl = `${homeUrl}?tool=${encodedId}&lang=en`;
    xDefaultUrl = canonicalUrl;
    keywords = [...activeTool.tagsSo, ...activeTool.tagsEn, 'Somali Super Toolkit'].join(', ');

    upsertDynamicJsonLd({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            {
              '@type': 'ListItem',
              position: 1,
              name: 'Somali Super Toolkit',
              item: homeUrl,
            },
            {
              '@type': 'ListItem',
              position: 2,
              name: catLabel,
              item: `${homeUrl}?category=${encodeURIComponent(activeTool.category)}`,
            },
            {
              '@type': 'ListItem',
              position: 3,
              name: toolName,
              item: canonicalUrl,
            },
          ],
        },
        {
          '@type': 'SoftwareApplication',
          name: toolName,
          applicationCategory: 'UtilitiesApplication',
          operatingSystem: 'All',
          url: canonicalUrl,
          description: toolDesc,
          inLanguage: ['so', 'en'],
          keywords,
          offers: {
            '@type': 'Offer',
            price: '0',
            priceCurrency: 'USD',
          },
        },
      ],
    });
  } else if (activeCategory) {
    const catLabel = isSo ? activeCategory.labelSo : activeCategory.labelEn;
    const catDesc = isSo ? activeCategory.descriptionSo : activeCategory.descriptionEn;
    title = `${catLabel} — Somali Super Toolkit`;
    description = `${catDesc} ${
      isSo ? 'Qalab bilaash ah oo u furan qof kasta.' : 'Free tools accessible to everyone.'
    }`;
    const encodedCat = encodeURIComponent(activeCategory.id);
    canonicalUrl = `${homeUrl}?category=${encodedCat}`;
    soAlternateUrl = `${homeUrl}?category=${encodedCat}&lang=so`;
    enAlternateUrl = `${homeUrl}?category=${encodedCat}&lang=en`;
    xDefaultUrl = canonicalUrl;
    keywords = `${catLabel}, ${activeCategory.labelSo}, ${activeCategory.labelEn}, ${DEFAULT_KEYWORDS}`;

    upsertDynamicJsonLd({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Somali Super Toolkit',
          item: homeUrl,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: catLabel,
          item: canonicalUrl,
        },
      ],
    });
  } else if (searchQuery && searchQuery.trim()) {
    const cleanQ = searchQuery.trim();
    title = isSo
      ? `Raadinta "${cleanQ}" — Somali Super Toolkit`
      : `Search "${cleanQ}" — Somali Super Toolkit`;
    description = isSo
      ? `Natiijooyinka raadinta qalabka "${cleanQ}" ee Somali Super Toolkit.`
      : `Search results for "${cleanQ}" on Somali Super Toolkit.`;
    canonicalUrl = homeUrl;
    robotsDirective = 'noindex, follow';
    upsertDynamicJsonLd(null);
  } else {
    title = isSo
      ? 'Somali Super Toolkit — Qalabkaaga Maalinlaha oo Bilaash ah'
      : 'Somali Super Toolkit — Free Daily Utility & Business Tools';
    description = isSo
      ? 'Isticmaal 37 qalab oo bilaash ah: Xisaabiyaha Sakada, GPA, Lacagaha, Qaansheegta, Salaadaha, CV-ga, iyo Caafimaadka. Fudud, ammaan ah, kuna shaqeeya offline.'
      : 'Use 37 free Somali utility tools: Zakat & GPA Calculators, Currency Converter, Invoice Maker, Prayer Times, CV Builder, and Health Trackers. Fast and offline-ready.';
    upsertDynamicJsonLd(null);
  }

  document.title = title;
  setMetaContent('meta[name="description"]', description);
  setMetaContent('meta[name="keywords"]', keywords);
  setMetaContent('meta[name="robots"]', robotsDirective);
  setMetaContent('meta[property="og:locale"]', isSo ? 'so_SO' : 'en_US');
  setMetaContent('meta[property="og:locale:alternate"]', isSo ? 'en_US' : 'so_SO');
  setMetaContent('meta[property="og:title"]', title);
  setMetaContent('meta[property="og:description"]', description);
  setMetaContent('meta[property="og:url"]', canonicalUrl);
  setMetaContent('meta[name="twitter:title"]', title);
  setMetaContent('meta[name="twitter:description"]', description);
  setMetaContent('meta[name="twitter:url"]', canonicalUrl);
  setLinkHref('link[rel="canonical"]', canonicalUrl);
  setLinkHref('link[rel="alternate"][hreflang="so"]', soAlternateUrl);
  setLinkHref('link[rel="alternate"][hreflang="en"]', enAlternateUrl);
  setLinkHref('link[rel="alternate"][hreflang="x-default"]', xDefaultUrl);
}
