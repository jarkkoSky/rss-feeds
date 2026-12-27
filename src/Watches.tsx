import { type FormEvent, useEffect, useState } from "react";
import { CATEGORIES } from "../shared/categories.ts";
import { findSection } from "../shared/sections.ts";
import { SOURCES, type Item, type Watch, type WatchInput } from "../shared/types.ts";
import { api } from "./api.ts";
import { CategorySelect, SubcategorySelect } from "./Categories.tsx";
import { price, siteName } from "./format.ts";

const BLANK: WatchInput = {
  name: "", keywords: "", exclude: "", min_price: null, max_price: null,
  sources: [], category: "", section: "", condition: "any", include_wanted: false, active: true,
};

function summary(watch: Watch): string {
  const { min_price: min, max_price: max } = watch;
  const section = findSection(watch.section);
  return [
    section ? [section.group, section.name].filter(Boolean).join(" › ")
      : CATEGORIES.find(({ id }) => id === watch.category)?.name,
    watch.sources.map(siteName).join(", "),
    min !== null && max !== null ? `${price(min)} to ${price(max)}`
      : max !== null ? `up to ${price(max)}` : min !== null ? `from ${price(min)}` : "",
    watch.condition === "any" ? "" : `${watch.condition} only`,
    watch.exclude ? `not ${watch.exclude}` : "",
  ].filter(Boolean).join(" · ") || "Any price, any condition";
}

export function Watches({ watches, reload }: { watches: Watch[]; reload: () => Promise<void> }) {
  const [editing, setEditing] = useState<Watch | "new" | null>(null);
  const [error, setError] = useState("");

  if (editing) {
    const close = () => setEditing(null);
    return <Editor watch={editing === "new" ? null : editing} close={close} reload={reload} />;
  }

  async function toggle(watch: Watch) {
    try {
      await api.saveWatch({ ...watch, active: !watch.active }, watch.id);
      setError("");
      await reload();
    } catch (problem) {
      setError((problem as Error).message);
    }
  }

  return (
    <>
      <header>
        <h1>Watches</h1>
        <button className="primary" onClick={() => setEditing("new")}>Add a watch</button>
      </header>
      {error && <p className="error" role="alert">{error}</p>}
      {watches.length === 0 && (
        <p className="empty">A watch is one thing you are looking for, such as “telecaster” under 900 €.</p>
      )}
      <ul className="watches">
        {watches.map((watch) => (
          <li key={watch.id} className={watch.active ? undefined : "paused"}>
            <button className="open" onClick={() => setEditing(watch)}>
              <strong>{watch.name}</strong>
              {watch.keywords && watch.keywords !== watch.name && <span>{watch.keywords}</span>}
              <span className="quiet">{summary(watch)}</span>
            </button>
            <label className="switch">
              <input type="checkbox" role="switch" checked={watch.active} onChange={() => toggle(watch)} />
              <span className="visually-hidden">Alerts for {watch.name}</span>
            </label>
          </li>
        ))}
      </ul>
    </>
  );
}

function Editor({ watch, close, reload }: { watch: Watch | null; close: () => void; reload: () => Promise<void> }) {
  const [form, setForm] = useState<WatchInput>(watch ?? BLANK);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{ checked: number; found: number; examples: Item[] } | null>(null);
  const set = (change: Partial<WatchInput>) => setForm((old) => ({ ...old, ...change }));

  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      api.preview(form).then(
        (result) => current && setPreview(result),
        () => current && setPreview(null), // An unfinished form has no preview; saving explains why.
      );
    }, 400);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [form]);

  async function act(action: () => Promise<unknown>) {
    setBusy(true);
    try {
      await action();
      await reload();
      close();
    } catch (problem) {
      setError((problem as Error).message);
      setBusy(false);
    }
  }

  const amount = (field: "min_price" | "max_price", label: string) => (
    <label>
      {label}
      <span className="money">
        <input inputMode="numeric" value={form[field] ?? ""}
          onChange={(event) => {
            const digits = event.target.value.replace(/\D/g, "").slice(0, 7);
            set({ [field]: digits ? Number(digits) : null });
          }} />
        €
      </span>
    </label>
  );

  return (
    <form className="editor" onSubmit={(event: FormEvent) => {
      event.preventDefault();
      void act(() => api.saveWatch(form, watch?.id));
    }}>
      <header>
        <h1>{watch ? "Edit watch" : "New watch"}</h1>
        <button type="button" onClick={close}>Cancel</button>
      </header>
      <label>
        Search words
        <input value={form.keywords} placeholder="telecaster, les paul studio" autoCapitalize="off" autoCorrect="off"
          onChange={(event) => set({ keywords: event.target.value })} />
        <small>A comma means “or”. Words without a comma must all be in the listing.</small>
      </label>
      <label>
        Leave out
        <input value={form.exclude} placeholder="squier, laukku" autoCapitalize="off" autoCorrect="off"
          onChange={(event) => set({ exclude: event.target.value })} />
      </label>
      <fieldset>
        <legend>Category</legend>
        <div className="stack">
          <CategorySelect value={form.category} onChange={(category) => set({ category, section: "" })} />
          <SubcategorySelect category={form.category} source={form.sources[0] ?? ""} value={form.section}
            onChange={(section) => set({ section })} />
        </div>
      </fieldset>
      <div className="pair">
        {amount("min_price", "Lowest price")}
        {amount("max_price", "Highest price")}
      </div>
      <fieldset>
        <legend>Condition</legend>
        <div className="choices">
          {(["any", "used", "new"] as const).map((value) => (
            <label key={value}>
              <input type="radio" name="condition" checked={form.condition === value}
                onChange={() => set({ condition: value })} />
              <span>{{ any: "Any", used: "Used", new: "New" }[value]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {SOURCES.length > 1 && <fieldset>
        <legend>Sites</legend>
        <div className="choices">
          <label>
            <input type="radio" name="site" checked={form.sources.length === 0} onChange={() => set({ sources: [], section: "" })} />
            <span>All</span>
          </label>
          {SOURCES.map(({ id, name }) => (
            <label key={id}>
              <input type="radio" name="site" checked={form.sources.length === 1 && form.sources[0] === id}
                onChange={() => set({ sources: [id], section: "" })} />
              <span>{name}</span>
            </label>
          ))}
        </div>
      </fieldset>}
      <label className="check">
        <input type="checkbox" checked={form.include_wanted}
          onChange={(event) => set({ include_wanted: event.target.checked })} />
        Also show “wanted to buy” ads
      </label>
      <label>
        Name
        <input value={form.name} placeholder={form.keywords || "Optional"} maxLength={80}
          onChange={(event) => set({ name: event.target.value })} />
      </label>

      {preview && (
        <section className="preview" aria-live="polite">
          <p>
            {preview.checked === 0 ? "No listings here have been read yet, so there is nothing to try this on."
              : `Matches ${preview.found} of the ${preview.checked} latest listings${form.category ? " in this category" : ""}.`}
          </p>
          <ul>
            {preview.examples.map((item) => (
              <li key={`${item.source}:${item.id}`}><span>{item.title}</span> <span>{price(item.price)}</span></li>
            ))}
          </ul>
        </section>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={busy}>Save watch</button>
      {watch && (
        <button type="button" className="danger" disabled={busy} onClick={() => act(() => api.deleteWatch(watch.id))}>
          Delete watch
        </button>
      )}
    </form>
  );
}
