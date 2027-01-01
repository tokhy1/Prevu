import {
  FileText,
  FolderOpen,
  ListTree,
  Palette,
  PanelLeft,
  Settings as SettingsIcon,
} from "lucide-react";
import { useAppState } from "../state/AppState";
import { THEMES } from "../themes/registry.js";
import styles from "./Toolbar.module.css";

/**
 * Top toolbar: sidebar/outline toggles, open actions, theme switcher, and
 * settings trigger.
 */
function Toolbar() {
  const {
    pickFile,
    pickFolder,
    settings,
    settingsOpen,
    updateSettings,
    toggleSettings,
  } = useAppState();

  return (
    <header className={styles.toolbar}>
      <button
        type="button"
        className={styles.iconButton}
        aria-label="Toggle sidebar"
        aria-pressed={settings.sidebarOpen}
        title="Toggle sidebar"
        onClick={() => {
          updateSettings({ sidebarOpen: !settings.sidebarOpen });
        }}
      >
        <PanelLeft size={16} aria-hidden="true" />
      </button>
      <span className={styles.brand}>Prevu</span>
      <span className={styles.badge}>Read-only</span>
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.button}
          onClick={() => {
            pickFile();
          }}
        >
          <FileText size={15} aria-hidden="true" />
          Open file
        </button>
        <button
          type="button"
          className={styles.button}
          onClick={() => {
            pickFolder();
          }}
        >
          <FolderOpen size={15} aria-hidden="true" />
          Open folder
        </button>

        <label className={styles.themePicker} title="Theme">
          <Palette size={14} aria-hidden="true" className={styles.themeIcon} />
          <select
            aria-label="Theme"
            className={styles.themeSelect}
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

        <button
          type="button"
          className={styles.iconButton}
          aria-label="Toggle outline"
          aria-pressed={settings.outlineOpen}
          title="Toggle outline"
          onClick={() => {
            updateSettings({ outlineOpen: !settings.outlineOpen });
          }}
        >
          <ListTree size={16} aria-hidden="true" />
        </button>

        <button
          type="button"
          className={styles.iconButton}
          aria-label="Settings"
          aria-expanded={settingsOpen}
          title="Settings"
          onClick={() => {
            toggleSettings();
          }}
        >
          <SettingsIcon size={16} aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}

export default Toolbar;
