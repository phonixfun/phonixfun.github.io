import React, { lazy, Suspense } from "react";
import ReactDOM from "react-dom/client"
import "@styles/globals.css";

// QR recipients should not load Three.js, initialize storage, or request game assets.
const Entry = window.location.hash.startsWith("#score") ? lazy(() => import("./assessment/ScoreReceiver")) : lazy(() => import("./App"));

const root = ReactDOM.createRoot(
    document.getElementById("root") as HTMLElement
);
root.render(
    <React.StrictMode>
        <Suspense fallback={<p role="status">Memuat Phonix Fun…</p>}><Entry /></Suspense>
    </React.StrictMode>
);
