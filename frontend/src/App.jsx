import { AppStateProvider, useAppState } from "./state/AppState";
import Toolbar from "./components/Toolbar";
import ErrorBanner from "./components/ErrorBanner";
import Sidebar from "./components/Sidebar";
import Viewer from "./components/Viewer";
import Outline from "./components/Outline";
import StatusBar from "./components/StatusBar";
import Settings from "./components/Settings";
import styles from "./App.module.css";

function AppShell() {
  const { settings } = useAppState();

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
