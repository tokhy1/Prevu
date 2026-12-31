import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./themes/themes.css";
import "./styles/global.css";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
