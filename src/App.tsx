/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Language, CategoryId, Tool, AppSettings } from './types';
import { CATEGORIES } from './data/categories';
import { TOOLS } from './data/tools';

import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { CategoriesSection } from './components/CategoriesSection';
import { ToolsDirectory } from './components/ToolsDirectory';
import { AboutSection } from './components/AboutSection';
import { Footer } from './components/Footer';

import { ToolWorkbenchModal } from './components/ToolWorkbenchModal';
import { SettingsModal } from './components/SettingsModal';
import { PrivacyModal } from './components/PrivacyModal';
import { ContactModal } from './components/ContactModal';
import { OwnerAnalyticsModal } from './components/OwnerAnalyticsModal';
import { ErrorBoundary } from './components/ErrorBoundary';

import { auth, OWNER_EMAIL } from './lib/firebase';
import { visitorTracker } from './lib/visitorTracker';
import { updateSeoMeta } from './lib/seo';
import { onAuthStateChanged, User } from 'firebase/auth';

export default function App() {
  const [language, setLanguage] = useState<Language>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const urlLang = params.get('lang');
      if (urlLang === 'so' || urlLang === 'en') return urlLang;
      return (localStorage.getItem('somali_toolkit_lang') as Language) || 'so';
    } catch {
      return 'so';
    }
  });

  const [settings, setSettings] = useState<AppSettings>(() => {
    return {
      language: 'so',
      defaultCurrency: 'USD',
      compactMode: false,
    };
  });

  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('somali_toolkit_favs');
      return saved ? JSON.parse(saved) : ['profit-calc', 'invoice-gen', 'currency-converter', 'qr-gen'];
    } catch {
      return ['profit-calc', 'invoice-gen', 'currency-converter', 'qr-gen'];
    }
  });

  const [selectedCategory, setSelectedCategory] = useState<CategoryId | 'all' | 'favorites'>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const cat = params.get('category');
      if (cat && CATEGORIES.some((c) => c.id === cat)) {
        return cat as CategoryId;
      }
    } catch {
      // ignore
    }
    return 'all';
  });

  const [searchQuery, setSearchQuery] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('q') || '';
    } catch {
      return '';
    }
  });

  const [activeTool, setActiveTool] = useState<Tool | null>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const toolId = params.get('tool');
      if (toolId) {
        return TOOLS.find((t) => t.id === toolId) || null;
      }
    } catch {
      // ignore
    }
    return null;
  });

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [ownerAnalyticsOpen, setOwnerAnalyticsOpen] = useState(false);

  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const isOwnerAuthenticated = Boolean(
    currentUser &&
      currentUser.emailVerified &&
      currentUser.email?.toLowerCase() === OWNER_EMAIL.toLowerCase()
  );

  // Firebase Auth listener + Live visitor tracking bootstrap
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setAuthReady(true);
    });

    void visitorTracker.init(language);

    const checkStealthRoute = () => {
      const hash = window.location.hash;
      const params = new URLSearchParams(window.location.search);
      if (hash === '#owner-analytics' || params.get('owner') === '1') {
        setOwnerAnalyticsOpen(true);
      }
      if (params.get('category') || params.get('q')) {
        const el = document.getElementById('tools');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }
    };
    checkStealthRoute();

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key.toLowerCase() === 'l' || e.key.toLowerCase() === 'a')) {
        e.preventDefault();
        setOwnerAnalyticsOpen((prev) => !prev);
      }
    };

    window.addEventListener('hashchange', checkStealthRoute);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      unsubscribe();
      visitorTracker.destroy();
      window.removeEventListener('hashchange', checkStealthRoute);
      window.removeEventListener('keydown', handleKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync language with settings, document lang attribute, and live tracker
  useEffect(() => {
    try {
      localStorage.setItem('somali_toolkit_lang', language);
      document.documentElement.lang = language;
      void visitorTracker.trackLanguageChange(language);
    } catch (e) {
      console.error(e);
    }
  }, [language]);

  // Dynamic SEO metadata & clean URL state sync for deep-link indexing
  useEffect(() => {
    const currentCat =
      selectedCategory !== 'all' && selectedCategory !== 'favorites'
        ? CATEGORIES.find((c) => c.id === selectedCategory)
        : undefined;

    updateSeoMeta({
      language,
      activeTool,
      activeCategory: currentCat,
      searchQuery,
    });

    try {
      const url = new URL(window.location.href);
      if (activeTool) {
        url.searchParams.set('tool', activeTool.id);
        url.searchParams.delete('category');
      } else {
        url.searchParams.delete('tool');
        if (currentCat) {
          url.searchParams.set('category', currentCat.id);
        } else {
          url.searchParams.delete('category');
        }
      }
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore history errors in sandboxed iframes
    }
  }, [language, activeTool, selectedCategory, searchQuery]);

  // Sync favorites
  useEffect(() => {
    try {
      localStorage.setItem('somali_toolkit_favs', JSON.stringify(favorites));
    } catch (e) {
      console.error(e);
    }
  }, [favorites]);

  const handleLanguageChange = (lang: Language) => {
    setLanguage(lang);
    setSettings((prev) => ({ ...prev, language: lang }));
  };

  const handleUpdateSettings = (newSettings: Partial<AppSettings>) => {
    setSettings((prev) => {
      const updated = { ...prev, ...newSettings };
      if (newSettings.language && newSettings.language !== language) {
        setLanguage(newSettings.language);
      }
      return updated;
    });
  };

  const toggleFavorite = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setFavorites((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectCategoryFromHeroOrGrid = (catId: CategoryId) => {
    setSelectedCategory(catId);
    const el = document.getElementById('tools');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleExploreClick = () => {
    const el = document.getElementById('tools');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleOpenTool = (tool: Tool) => {
    setActiveTool(tool);
    void visitorTracker.trackToolOpen(tool.id);
  };

  // Compute tool count per category
  const toolCounts = CATEGORIES.reduce((acc, cat) => {
    acc[cat.id] = TOOLS.filter((t) => t.category === cat.id).length;
    return acc;
  }, {} as Record<string, number>);

  const activeCategory = activeTool
    ? CATEGORIES.find((c) => c.id === activeTool.category)
    : undefined;

  return (
    <ErrorBoundary language={language}>
      <div className="min-h-screen flex flex-col bg-white text-slate-900 selection:bg-[#E3F2FD] selection:text-[#0A2342]">
        {/* 1. Header */}
        <Header
          language={language}
          onLanguageChange={handleLanguageChange}
          onOpenSettings={() => setSettingsOpen(true)}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onOpenOwnerAnalytics={() => setOwnerAnalyticsOpen(true)}
          isOwnerAuthenticated={isOwnerAuthenticated}
        />

        <main className="flex-1">
          {/* 2. Hero Section */}
          <Hero
            language={language}
            onExploreClick={handleExploreClick}
            totalTools={TOOLS.length}
          />

          {/* 3. Categories Section */}
          <CategoriesSection
            categories={CATEGORIES}
            language={language}
            onSelectCategory={handleSelectCategoryFromHeroOrGrid}
            toolCounts={toolCounts}
          />

          {/* 4. Tools Directory */}
          <ToolsDirectory
            tools={TOOLS}
            categories={CATEGORIES}
            selectedCategory={selectedCategory}
            onCategoryChange={setSelectedCategory}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onOpenTool={handleOpenTool}
            favorites={favorites}
            onToggleFavorite={toggleFavorite}
            language={language}
          />

          {/* 5. About Section */}
          <AboutSection language={language} />
        </main>

        {/* 6. Footer */}
        <Footer
          language={language}
          onOpenPrivacy={() => setPrivacyOpen(true)}
          onOpenContact={() => setContactOpen(true)}
          onOpenAbout={() => {
            const el = document.getElementById('about');
            if (el) el.scrollIntoView({ behavior: 'smooth' });
          }}
        />

        {/* Interactive Tool Workbench Dialog */}
        <ToolWorkbenchModal
          tool={activeTool}
          category={activeCategory}
          language={language}
          onClose={() => setActiveTool(null)}
          isFavorite={activeTool ? favorites.includes(activeTool.id) : false}
          onToggleFavorite={(id) => toggleFavorite(id)}
        />

        {/* Settings Modal */}
        <SettingsModal
          isOpen={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          favoritesCount={favorites.length}
        />

        {/* Privacy Policy Modal */}
        <PrivacyModal
          isOpen={privacyOpen}
          onClose={() => setPrivacyOpen(false)}
          language={language}
        />

        {/* Contact & Feedback Modal */}
        <ContactModal
          isOpen={contactOpen}
          onClose={() => setContactOpen(false)}
          language={language}
        />

        {/* Private Owner-Only Live Visitor & Device Analytics */}
        <OwnerAnalyticsModal
          isOpen={ownerAnalyticsOpen}
          onClose={() => setOwnerAnalyticsOpen(false)}
          language={language}
          user={currentUser}
          authReady={authReady}
          tools={TOOLS}
        />
      </div>
    </ErrorBoundary>
  );
}
