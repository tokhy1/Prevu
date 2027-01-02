import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  Eye,
  Heart,
  Moon,
  RotateCcw,
  Search,
  Sparkles,
  Sun,
  X,
} from "lucide-react";
import { useAppState } from "../state/AppState";
import {
  getThemeSwatch,
  resolveThemeVariant,
  THEME_CATEGORIES,
  THEMES,
} from "../themes/registry.js";
import styles from "./ThemeStudio.module.css";

const TABS = [
  { id: "all", label: "All Themes" },
  { id: "favorites", label: "Favorites" },
  ...THEME_CATEGORIES.map((category) => ({
    id: category.id,
    label: category.shortLabel,
  })),
];

function categoryLabelFor(id) {
  const found = THEME_CATEGORIES.find((cat) => cat.id === id);
  return found ? found.label : id;
}

/**
 * Interactive Theme Studio modal with 12 curated themes, 4 categories,
 * Favorites, search, light/dark variants, live preview, and Apply Theme.
 */
function ThemeStudio() {
  const {
    settings,
    themeVariant,
    favoriteThemes,
    themeStudioOpen,
    previewTheme,
    toggleThemeStudio,
    setPreviewTheme,
    applyTheme,
    toggleFavoriteTheme,
  } = useAppState();

  const [activeTab, setActiveTab] = useState("all");
  const [query, setQuery] = useState("");
  const [cardVariants, setCardVariants] = useState({});

  useEffect(() => {
    if (!themeStudioOpen) {
      return undefined;
    }
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        toggleThemeStudio(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [themeStudioOpen, toggleThemeStudio]);

  const filteredThemes = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return THEMES.filter((theme) => {
      if (activeTab === "favorites" && !favoriteThemes.includes(theme.id)) {
        return false;
      }
      if (
        activeTab !== "all" &&
        activeTab !== "favorites" &&
        theme.category !== activeTab
      ) {
        return false;
      }
      if (!normalizedQuery) {
        return true;
      }
      const haystack = [
        theme.label,
        theme.description,
        categoryLabelFor(theme.category),
        ...theme.tags,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [activeTab, favoriteThemes, query]);

  const getCardVariant = (theme) => {
    const stored = cardVariants[theme.id];
    if (stored && theme.variants.includes(stored)) {
      return stored;
    }
    if (previewTheme?.theme === theme.id) {
      return resolveThemeVariant(theme.id, previewTheme.variant);
    }
    if (settings.theme === theme.id) {
      return resolveThemeVariant(theme.id, themeVariant);
    }
    return theme.defaultVariant;
  };

  const handleVariantPick = (theme, variant) => {
    setCardVariants((prev) => ({ ...prev, [theme.id]: variant }));
    if (previewTheme?.theme === theme.id) {
      setPreviewTheme({ theme: theme.id, variant });
    }
  };

  const activeCategoryMeta = THEME_CATEGORIES.find(
    (category) => category.id === activeTab,
  );

  return (
    <AnimatePresence>
      {themeStudioOpen ? (
        <motion.div
          className={styles.backdrop}
          role="presentation"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              toggleThemeStudio(false);
            }
          }}
        >
          <motion.section
            className={styles.dialog}
            role="dialog"
            aria-modal="true"
            aria-label="Theme Studio"
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 360, damping: 32 }}
          >
            <header className={styles.header}>
              <div className={styles.brandBlock}>
                <div className={styles.eyebrow}>
                  <Sparkles size={12} aria-hidden="true" />
                  <span>THEME STUDIO · 12 CURATED PALETTES</span>
                </div>
                <h2 className={styles.title}>
                  Pick your reading aesthetic
                </h2>
                <p className={styles.subtitle}>
                  {activeCategoryMeta
                    ? activeCategoryMeta.tagline
                    : activeTab === "favorites"
                      ? "Your saved go-to vibes, synced locally."
                      : "Preview live on your document or apply instantly."}
                </p>
              </div>
              <button
                type="button"
                className={styles.closeButton}
                aria-label="Close Theme Studio"
                onClick={() => {
                  toggleThemeStudio(false);
                }}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </header>

            <div className={styles.controls}>
              <nav
                className={styles.tabs}
                role="tablist"
                aria-label="Theme categories"
              >
                {TABS.map((tab) => {
                  const selected = activeTab === tab.id;
                  const count =
                    tab.id === "all"
                      ? THEMES.length
                      : tab.id === "favorites"
                        ? favoriteThemes.length
                        : THEMES.filter((t) => t.category === tab.id).length;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      className={`${styles.tab} ${selected ? styles.tabActive : ""}`}
                      onClick={() => {
                        setActiveTab(tab.id);
                      }}
                    >
                      {selected ? (
                        <motion.span
                          layoutId="themeStudioActiveTab"
                          className={styles.tabIndicator}
                          transition={{
                            type: "spring",
                            stiffness: 420,
                            damping: 34,
                          }}
                        />
                      ) : null}
                      <span className={styles.tabLabel}>{tab.label}</span>
                      <span className={styles.tabCount}>{count}</span>
                    </button>
                  );
                })}
              </nav>

              <label className={styles.searchWrap}>
                <Search size={14} aria-hidden="true" className={styles.searchIcon} />
                <input
                  type="search"
                  className={styles.searchInput}
                  placeholder="Search themes, moods, colors..."
                  aria-label="Search themes"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                  }}
                />
              </label>
            </div>

            <AnimatePresence>
              {previewTheme ? (
                <motion.div
                  className={styles.previewBanner}
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                >
                  <div className={styles.previewBannerInner}>
                    <span>
                      Live preview active:{" "}
                      <strong>
                        {THEMES.find((t) => t.id === previewTheme.theme)?.label ??
                          previewTheme.theme}
                      </strong>{" "}
                      ({previewTheme.variant})
                    </span>
                    <div className={styles.previewBannerActions}>
                      <button
                        type="button"
                        className={styles.ghostButton}
                        onClick={() => {
                          setPreviewTheme(null);
                        }}
                      >
                        <RotateCcw size={13} aria-hidden="true" />
                        Revert
                      </button>
                      <button
                        type="button"
                        className={styles.applyButton}
                        onClick={() => {
                          applyTheme(previewTheme.theme, previewTheme.variant);
                        }}
                      >
                        <Check size={13} aria-hidden="true" />
                        Apply Theme
                      </button>
                    </div>
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>

            <div className={styles.gridWrap}>
              {filteredThemes.length === 0 ? (
                <div className={styles.emptyState}>
                  <p className={styles.emptyTitle}>
                    {activeTab === "favorites" && !query.trim()
                      ? "No favorites yet"
                      : "No themes match your search"}
                  </p>
                  <p className={styles.emptyText}>
                    {activeTab === "favorites" && !query.trim()
                      ? "Tap the heart on any theme card to pin it here."
                      : "Try another keyword like neon, minimal, violet, or forest."}
                  </p>
                </div>
              ) : (
                <motion.div layout className={styles.grid}>
                  <AnimatePresence mode="popLayout">
                    {filteredThemes.map((theme) => {
                      const variant = getCardVariant(theme);
                      const swatch = getThemeSwatch(theme.id, variant);
                      const isFavorite = favoriteThemes.includes(theme.id);
                      const isApplied =
                        settings.theme === theme.id && themeVariant === variant;
                      const isPreviewing =
                        previewTheme?.theme === theme.id &&
                        previewTheme?.variant === variant;

                      return (
                        <motion.article
                          key={theme.id}
                          layout
                          className={`${styles.card} ${isApplied ? styles.cardApplied : ""} ${isPreviewing ? styles.cardPreviewing : ""}`}
                          initial={{ opacity: 0, scale: 0.96, y: 10 }}
                          animate={{ opacity: 1, scale: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.95 }}
                          transition={{ duration: 0.2 }}
                          whileHover={{ y: -2 }}
                        >
                          <div
                            className={styles.previewWindow}
                            style={{
                              background: swatch.gradient,
                            }}
                          >
                            <div
                              className={styles.miniDoc}
                              style={{
                                background: swatch.bg,
                                color: swatch.text,
                              }}
                            >
                              <div className={styles.miniChrome}>
                                <span
                                  className={styles.miniDot}
                                  style={{ background: swatch.accent }}
                                />
                                <span
                                  className={styles.miniBar}
                                  style={{ background: swatch.surface }}
                                />
                              </div>
                              <div
                                className={styles.miniLineTitle}
                                style={{ background: swatch.text }}
                              />
                              <div
                                className={styles.miniLine}
                                style={{ background: swatch.text, opacity: 0.45 }}
                              />
                              <div
                                className={styles.miniPill}
                                style={{ background: swatch.accent }}
                              />
                            </div>

                            <button
                              type="button"
                              className={`${styles.favoriteButton} ${isFavorite ? styles.favoriteActive : ""}`}
                              aria-label={
                                isFavorite
                                  ? `Remove ${theme.label} from favorites`
                                  : `Add ${theme.label} to favorites`
                              }
                              aria-pressed={isFavorite}
                              onClick={() => {
                                toggleFavoriteTheme(theme.id);
                              }}
                            >
                              <Heart
                                size={14}
                                fill={isFavorite ? "currentColor" : "none"}
                                aria-hidden="true"
                              />
                            </button>

                            {isApplied ? (
                              <span className={styles.activeBadge}>Active</span>
                            ) : isPreviewing ? (
                              <span className={styles.previewBadge}>Preview</span>
                            ) : null}
                          </div>

                          <div className={styles.cardBody}>
                            <div className={styles.cardHeader}>
                              <div>
                                <span className={styles.cardCategory}>
                                  {categoryLabelFor(theme.category)}
                                </span>
                                <h3 className={styles.cardTitle}>
                                  {theme.label}
                                </h3>
                              </div>

                              {theme.variants.length > 1 ? (
                                <div
                                  className={styles.variantToggle}
                                  role="group"
                                  aria-label={`${theme.label} variant`}
                                >
                                  {theme.variants.includes("dark") ? (
                                    <button
                                      type="button"
                                      className={`${styles.variantButton} ${variant === "dark" ? styles.variantActive : ""}`}
                                      aria-label={`${theme.label} dark variant`}
                                      aria-pressed={variant === "dark"}
                                      onClick={() => {
                                        handleVariantPick(theme, "dark");
                                      }}
                                    >
                                      <Moon size={12} aria-hidden="true" />
                                    </button>
                                  ) : null}
                                  {theme.variants.includes("light") ? (
                                    <button
                                      type="button"
                                      className={`${styles.variantButton} ${variant === "light" ? styles.variantActive : ""}`}
                                      aria-label={`${theme.label} light variant`}
                                      aria-pressed={variant === "light"}
                                      onClick={() => {
                                        handleVariantPick(theme, "light");
                                      }}
                                    >
                                      <Sun size={12} aria-hidden="true" />
                                    </button>
                                  ) : null}
                                </div>
                              ) : (
                                <span className={styles.variantLabel}>
                                  {variant}
                                </span>
                              )}
                            </div>

                            <p className={styles.cardDesc}>{theme.description}</p>

                            <div className={styles.swatchRow} aria-label={`${theme.label} color palette`}>
                              {[
                                { label: "Background", color: swatch.bg },
                                { label: "Surface", color: swatch.surface },
                                { label: "Accent", color: swatch.accent },
                                { label: "Text", color: swatch.text },
                              ].map((chip) => (
                                <span
                                  key={chip.label}
                                  className={styles.swatchChip}
                                  title={`${chip.label}: ${chip.color}`}
                                  style={{ background: chip.color }}
                                />
                              ))}
                              <span className={styles.swatchHex}>
                                {swatch.accent}
                              </span>
                            </div>

                            <div className={styles.cardActions}>
                              <button
                                type="button"
                                className={styles.previewButton}
                                onClick={() => {
                                  if (isPreviewing) {
                                    setPreviewTheme(null);
                                  } else {
                                    setPreviewTheme({
                                      theme: theme.id,
                                      variant,
                                    });
                                  }
                                }}
                              >
                                <Eye size={13} aria-hidden="true" />
                                {isPreviewing ? "Stop Preview" : "Live Preview"}
                              </button>
                              <button
                                type="button"
                                className={styles.applyButton}
                                onClick={() => {
                                  applyTheme(theme.id, variant);
                                }}
                              >
                                <Check size={13} aria-hidden="true" />
                                {isApplied ? "Applied" : "Apply Theme"}
                              </button>
                            </div>
                          </div>
                        </motion.article>
                      );
                    })}
                  </AnimatePresence>
                </motion.div>
              )}
            </div>
          </motion.section>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

export default ThemeStudio;
