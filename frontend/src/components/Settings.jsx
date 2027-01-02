import { useEffect } from "react";
import { RotateCcw, X } from "lucide-react";
import { getShortcutList } from "../hooks/useShortcuts.js";
import { useAppState } from "../state/AppState";
import {
  CODE_THEMES,
  DOC_WIDTHS,
  FONTS,
  THEMES,
} from "../themes/registry.js";
import styles from "./Settings.module.css";

/**
 * Preferences modal dialog. Changes apply immediately and persist via Go.
 */
function Settings() {
  const {
    settings,
    settingsOpen,
    updateSettings,
    resetSettings,
    toggleSettings,
    toggleThemeStudio,
  } = useAppState();

  useEffect(() => {
    if (!settingsOpen) {
      return undefined;
    }
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        toggleSettings(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [settingsOpen, toggleSettings]);

  if (!settingsOpen) {
    return null;
  }

  const shortcuts = getShortcutList();

  return (
    <div
      className={styles.backdrop}
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          toggleSettings(false);
        }
      }}
    >
      <section
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
      >
        <header className={styles.header}>
          <h2 className={styles.title}>Settings</h2>
          <button
            type="button"
            className={styles.closeButton}
            aria-label="Close settings"
            onClick={() => {
              toggleSettings(false);
            }}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </header>

        <div className={styles.body}>
          <fieldset className={styles.group}>
            <legend className={styles.legend}>Appearance</legend>

            <label className={styles.row}>
              <span className={styles.label}>Theme</span>
              <select
                className={styles.select}
                value={settings.theme}
                onChange={(event) => {
                  updateSettings({ theme: event.target.value });
                }}
              >
                {THEMES.map((theme) => (
                  <option key={theme.id} value={theme.id}>
                    {theme.label}
                  </option>
                ))}
              </select>
            </label>

            <div className={styles.row}>
              <span className={styles.label}>Theme Studio</span>
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={() => {
                  toggleSettings(false);
                  toggleThemeStudio(true);
                }}
              >
                Browse 12 Themes
              </button>
            </div>

            <label className={styles.row}>
              <span className={styles.label}>Code theme</span>
              <select
                className={styles.select}
                value={settings.codeTheme}
                onChange={(event) => {
                  updateSettings({ codeTheme: event.target.value });
                }}
              >
                {CODE_THEMES.map((theme) => (
                  <option key={theme.id} value={theme.id}>
                    {theme.label}
                  </option>
                ))}
              </select>
            </label>
          </fieldset>

          <fieldset className={styles.group}>
            <legend className={styles.legend}>Typography & Layout</legend>

            <label className={styles.row}>
              <span className={styles.label}>Font</span>
              <select
                className={styles.select}
                value={settings.font}
                onChange={(event) => {
                  updateSettings({ font: event.target.value });
                }}
              >
                {FONTS.map((font) => (
                  <option key={font.id} value={font.id}>
                    {font.label}
                  </option>
                ))}
              </select>
            </label>

            <label className={styles.row}>
              <span className={styles.label}>Font size ({settings.fontSize}px)</span>
              <input
                type="range"
                aria-label="Font size"
                className={styles.range}
                min={12}
                max={24}
                step={1}
                value={settings.fontSize}
                onChange={(event) => {
                  updateSettings({ fontSize: Number(event.target.value) });
                }}
              />
            </label>

            <label className={styles.row}>
              <span className={styles.label}>
                Line height ({settings.lineHeight.toFixed(1)})
              </span>
              <input
                type="range"
                aria-label="Line height"
                className={styles.range}
                min={1.2}
                max={2.2}
                step={0.1}
                value={settings.lineHeight}
                onChange={(event) => {
                  updateSettings({ lineHeight: Number(event.target.value) });
                }}
              />
            </label>

            <label className={styles.row}>
              <span className={styles.label}>Document width</span>
              <select
                className={styles.select}
                value={settings.docWidth}
                onChange={(event) => {
                  updateSettings({ docWidth: event.target.value });
                }}
              >
                {DOC_WIDTHS.map((width) => (
                  <option key={width.id} value={width.id}>
                    {width.label}
                  </option>
                ))}
              </select>
            </label>

            <label className={styles.row}>
              <span className={styles.label}>Zoom ({settings.zoom}%)</span>
              <input
                type="range"
                aria-label="Zoom"
                className={styles.range}
                min={50}
                max={200}
                step={10}
                value={settings.zoom}
                onChange={(event) => {
                  updateSettings({ zoom: Number(event.target.value) });
                }}
              />
            </label>
          </fieldset>

          <fieldset className={styles.group}>
            <legend className={styles.legend}>Code & Workspace</legend>

            <label className={styles.checkRow}>
              <input
                type="checkbox"
                checked={settings.lineNumbers}
                onChange={(event) => {
                  updateSettings({ lineNumbers: event.target.checked });
                }}
              />
              <span>Line numbers in code blocks</span>
            </label>

            <label className={styles.checkRow}>
              <input
                type="checkbox"
                checked={settings.lineWrap}
                onChange={(event) => {
                  updateSettings({ lineWrap: event.target.checked });
                }}
              />
              <span>Wrap long lines in code blocks</span>
            </label>

            <label className={styles.checkRow}>
              <input
                type="checkbox"
                checked={settings.sidebarOpen}
                onChange={(event) => {
                  updateSettings({ sidebarOpen: event.target.checked });
                }}
              />
              <span>Show sidebar</span>
            </label>

            <label className={styles.checkRow}>
              <input
                type="checkbox"
                checked={settings.outlineOpen}
                onChange={(event) => {
                  updateSettings({ outlineOpen: event.target.checked });
                }}
              />
              <span>Show outline</span>
            </label>

            <label className={styles.checkRow}>
              <input
                type="checkbox"
                checked={settings.autoRefresh}
                onChange={(event) => {
                  updateSettings({ autoRefresh: event.target.checked });
                }}
              />
              <span>Auto refresh when file changes</span>
            </label>

            <label className={styles.checkRow}>
              <input
                type="checkbox"
                checked={settings.restoreScroll}
                onChange={(event) => {
                  updateSettings({ restoreScroll: event.target.checked });
                }}
              />
              <span>Restore scroll position</span>
            </label>

            <label className={styles.checkRow}>
              <input
                type="checkbox"
                checked={settings.openLastFile}
                onChange={(event) => {
                  updateSettings({ openLastFile: event.target.checked });
                }}
              />
              <span>Open last file on startup</span>
            </label>
          </fieldset>

          <fieldset className={styles.group}>
            <legend className={styles.legend}>Keyboard Shortcuts</legend>
            <dl className={styles.shortcutList}>
              {shortcuts.map((shortcut) => (
                <div key={shortcut.label} className={styles.shortcutRow}>
                  <dt className={styles.shortcutLabel}>{shortcut.label}</dt>
                  <dd className={styles.shortcutKeys}>
                    {shortcut.keys.map((key, index) => (
                      <span key={`${shortcut.label}-${key}`}>
                        {index > 0 ? (
                          <span className={styles.keyPlus}>+</span>
                        ) : null}
                        <kbd className={styles.kbd}>{key}</kbd>
                      </span>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </fieldset>
        </div>

        <footer className={styles.footer}>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={() => {
              resetSettings();
            }}
          >
            <RotateCcw size={14} aria-hidden="true" />
            Reset to defaults
          </button>
          <button
            type="button"
            className={styles.primaryButton}
            onClick={() => {
              toggleSettings(false);
            }}
          >
            Done
          </button>
        </footer>
      </section>
    </div>
  );
}

export default Settings;
