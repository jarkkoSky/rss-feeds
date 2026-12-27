import { useEffect, useState } from "react";
import { CATEGORIES } from "../shared/categories.ts";
import { SECTIONS, type Section } from "../shared/sections.ts";
import { SOURCES, type Item } from "../shared/types.ts";
import { api } from "./api.ts";
import { Listing } from "./Listing.tsx";

const EVERYTHING = { category: "", section: "", source: "", search: "" };
// Kept while the app is open, so that a visit to another tab does not lose it.
let remembered = EVERYTHING;

/** The sites' own subcategories, grouped as on the site. */
function subcategories(category: string, source: string) {
  const groups = new Map<string, Section[]>();
  if (!category) return [];
  for (const site of SOURCES) {
    if (source && source !== site.id) continue;
    for (const section of SECTIONS[site.id]) {
      if (section.category !== category) continue;
      const label = [site.name, section.group].filter(Boolean).join(": ");
      groups.set(label, [...(groups.get(label) ?? []), section]);
    }
  }
  return [...groups].map(([label, sections]) => ({ label, sections }));
}

export function Browse() {
  const [filter, setFilter] = useState(remembered);
  const [items, setItems] = useState<Item[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const set = (change: Partial<typeof filter>) => setFilter((old) => ({ ...old, ...change }));

  useEffect(() => {
    remembered = filter;
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const page = await api.items(filter);
        if (!current) return;
        setItems(page.items);
        setNext(page.next);
        setError("");
      } catch (problem) {
        if (current) setError((problem as Error).message);
      }
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [filter, attempt]);

  const groups = subcategories(filter.category, filter.source);

  async function more() {
    setLoadingMore(true);
    try {
      const asked = filter;
      const page = await api.items({ ...asked, after: next! });
      if (asked !== remembered) return; // The filter changed meanwhile.
      setItems((old) => [...(old ?? []), ...page.items]);
      setNext(page.next);
    } catch (problem) {
      setError((problem as Error).message);
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <>
      <h1>Browse</h1>
      <div className="filters">
        <input type="search" aria-label="Search all listings" placeholder="Search all listings" value={filter.search}
          onChange={(event) => set({ search: event.target.value })} />
        <select aria-label="Category" value={filter.category} onChange={(event) => set({ category: event.target.value, section: "" })}>
          <option value="">All categories</option>
          {CATEGORIES.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>
        <select aria-label="Site" value={filter.source} onChange={(event) => set({ source: event.target.value, section: "" })}>
          <option value="">Both sites</option>
          {SOURCES.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>
        {groups.length > 0 && (
          <select className="wide" aria-label="Subcategory" value={filter.section}
            onChange={(event) => set({ section: event.target.value })}>
            <option value="">All subcategories</option>
            {groups.map(({ label, sections }) => (
              <optgroup key={label} label={label}>
                {sections.map(({ path, name }) => <option key={path} value={path}>{name}</option>)}
              </optgroup>
            ))}
          </select>
        )}
      </div>
      {error && (
        <div className="notice bad" role="alert">
          <p>{error}</p>
          <button onClick={() => setAttempt(attempt + 1)}>Try again</button>
        </div>
      )}
      {!items && !error && <p className="quiet loading">Loading…</p>}
      {items?.length === 0 && (
        <div className="empty">
          <p>Nothing on sale matches these filters.</p>
          {filter !== EVERYTHING && <button onClick={() => setFilter(EVERYTHING)}>Clear filters</button>}
        </div>
      )}
      <ul className="finds">
        {items?.map((item) => <li key={`${item.source}:${item.id}`}><Listing item={item} /></li>)}
      </ul>
      {next && <button className="more" disabled={loadingMore} onClick={more}>{loadingMore ? "Loading…" : "Show more"}</button>}
    </>
  );
}
