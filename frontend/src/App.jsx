import { useShortcuts } from "./hooks/useShortcuts.js";
import { AppStateProvider, useAppState } from "./state/AppState";
import Toolbar from "./components/Toolbar";
import ErrorBanner from "./components/ErrorBanner";
import Sidebar from "./components/Sidebar";
import Viewer from "./components/Viewer";
import Outline from "./components/Outline";
import StatusBar from "./components/StatusBar";
import Settings from "./components/Settings";
import ThemeStudio from "./components/ThemeStudio";
import LinkConfirmDialog from "./components/LinkConfirmDialog";
import styles from "./App.module.css";

function AppShell() {
  const { settings } = useAppState();
  useShortcuts();

  return (
    <div className={styles.app} data-file-drop-target>
      <Toolbar />
      <ErrorBanner />
      <div className={styles.workspace}>
        {settings.sidebarOpen ? <Sidebar /> : null}
        <Viewer />
        {settings.outlineOpen ? <Outline /> : null}
      </div>
      <StatusBar />
      <Settings />
      <ThemeStudio />
      <LinkConfirmDialog />
    </div>
  );
}

function App() {
  return (
    <AppStateProvider>
      <AppShell />
    </AppStateProvider>
  );
}

export default App;
