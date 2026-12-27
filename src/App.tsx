import { useCallback, useEffect, useState } from "react";
import type { Hit, Status, Watch } from "../shared/types.ts";
import { ApiError, api } from "./api.ts";
import { Browse } from "./Browse.tsx";
import { Finds } from "./Finds.tsx";
import { Login } from "./Login.tsx";
import { refresh } from "./push.ts";
import { Settings } from "./Settings.tsx";
import { Watches } from "./Watches.tsx";

const VIEWS = { finds: "Finds", browse: "Browse", watches: "Watches", settings: "Settings" } as const;
type View = keyof typeof VIEWS;

const readLocation = (url: string): { view: View; hit: string | null } => {
  const params = new URL(url).searchParams;
  const view = params.get("view");
  return { view: view && view in VIEWS ? (view as View) : "finds", hit: params.get("hit") };
};

export function App() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [{ view, hit }, setPlace] = useState(() => readLocation(location.href));
  const [data, setData] = useState<{ hits: Hit[]; watches: Watch[]; status: Status } | null>(null);
  const [error, setError] = useState("");

  const go = useCallback((url: string) => {
    history.replaceState(null, "", url);
    setPlace(readLocation(new URL(url, location.href).href));
    window.scrollTo(0, 0);
  }, []);

  const load = useCallback(async () => {
    try {
      const [hits, watches, status] = await Promise.all([api.hits(), api.watches(), api.status()]);
      setData({ hits, watches, status });
      setSignedIn(true);
      setError("");
    } catch (problem) {
      if (problem instanceof ApiError && problem.status === 401) setSignedIn(false);
      else setError((problem as Error).message);
    }
  }, []);

  useEffect(() => {
    void load();
    const onVisible = () => document.visibilityState === "visible" && void load();
    const onMessage = (event: MessageEvent) => {
      if (typeof event.data?.open !== "string") return;
      go(event.data.open);
      void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    navigator.serviceWorker?.addEventListener("message", onMessage);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      navigator.serviceWorker?.removeEventListener("message", onMessage);
    };
  }, [load, go]);

  useEffect(() => {
    if (signedIn) refresh().catch(console.error);
  }, [signedIn]);

  if (signedIn === false) return <Login onDone={load} />;

  return (
    <>
      <main>
        {error && (
          <div className="notice bad" role="alert">
            <p>{error}</p>
            <button onClick={load}>Try again</button>
          </div>
        )}
        {!data && !error && <p className="quiet loading">Loading…</p>}
        {data && view === "finds" && <Finds {...data} highlight={hit} go={go} />}
        {data && view === "browse" && <Browse />}
        {data && view === "watches" && <Watches watches={data.watches} reload={load} />}
        {data && view === "settings" && <Settings status={data.status} reload={load} />}
      </main>
      <nav aria-label="Main">
        {(Object.keys(VIEWS) as View[]).map((key) => (
          <button key={key} aria-current={view === key ? "page" : undefined}
            onClick={() => go(key === "finds" ? "/" : `/?view=${key}`)}>
            {VIEWS[key]}
          </button>
        ))}
      </nav>
    </>
  );
}
