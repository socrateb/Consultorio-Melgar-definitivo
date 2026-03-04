import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { startSyncWorker } from "./sync/outbox";
import "./styles/global.css";
import "./styles/layout.css";

startSyncWorker();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
