import { AppStateProvider } from "./state/AppState";
import Toolbar from "./components/Toolbar";
import ErrorBanner from "./components/ErrorBanner";
import Sidebar from "./components/Sidebar";
import Viewer from "./components/Viewer";
import Outline from "./components/Outline";
import StatusBar from "./components/StatusBar";
import styles from "./App.module.css";

function App() {
  return (
    <AppStateProvider>
      <div className={styles.app} data-file-drop-target>
        <Toolbar />
        <ErrorBanner />
        <div className={styles.workspace}>
          <Sidebar />
          <Viewer />
          <Outline />
        </div>
        <StatusBar />
      </div>
    </AppStateProvider>
  );
}

export default App;
