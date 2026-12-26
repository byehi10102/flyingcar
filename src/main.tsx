import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";

// No StrictMode: its dev-only double effect mount builds the whole 57k-building
// city twice at once, roughly doubling load time and memory.
createRoot(document.getElementById("root")!, {
  onUncaughtError: error => window.dispatchEvent(new CustomEvent('aero-game-fault', { detail: error })),
}).render(<App />);
