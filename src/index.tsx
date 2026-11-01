import React, { lazy, Suspense } from "react";
import ReactDOM from "react-dom/client"
import "@styles/globals.css";
import { LangContextProvider, useText } from "./contexts/LangContext";

// QR recipients should not load Three.js, initialize storage, or request game assets.
const Entry = window.location.hash.startsWith("#score") ? lazy(() => import("./assessment/ScoreReceiver")) : lazy(() => import("./App"));
function Loading() { const t = useText(); return <p role="status">{t("loading.app")}</p>; }

const root = ReactDOM.createRoot(
    document.getElementById("root") as HTMLElement
);
root.render(
    <React.StrictMode>
        <LangContextProvider><Suspense fallback={<Loading />}><Entry /></Suspense></LangContextProvider>
    </React.StrictMode>
);
