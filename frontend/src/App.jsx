import Toolbar from "./components/Toolbar";
import Sidebar from "./components/Sidebar";
import Viewer from "./components/Viewer";
import Outline from "./components/Outline";
import StatusBar from "./components/StatusBar";
import styles from "./App.module.css";

function App() {
  return (
    <div className={styles.app}>
      <Toolbar />
      <div className={styles.workspace}>
        <Sidebar />
        <Viewer />
        <Outline />
      </div>
      <StatusBar />
    </div>
  );
}

export default App;
