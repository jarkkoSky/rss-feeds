import { CATEGORIES, type CategoryId } from "../shared/categories.ts";
import { SECTIONS, type Section } from "../shared/sections.ts";
import { SOURCES } from "../shared/types.ts";

export function CategorySelect({ value, onChange }: { value: string; onChange: (value: CategoryId | "") => void }) {
  return (
    <select aria-label="Category" value={value} onChange={(event) => onChange(event.target.value as CategoryId | "")}>
      <option value="">All categories</option>
      {CATEGORIES.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
    </select>
  );
}

interface SubcategoryProps {
  category: string;
  /** A site's id, or empty for every site. */
  source: string;
  value: string;
  onChange: (value: string) => void;
}

/** The sites' own subcategories, grouped as on the site. Shown once a category is chosen. */
export function SubcategorySelect({ category, source, value, onChange }: SubcategoryProps) {
  const groups = new Map<string, Section[]>();
  for (const site of SOURCES) {
    if (source && source !== site.id) continue;
    for (const section of SECTIONS[site.id]) {
      if (section.category !== category) continue;
      const label = [site.name, section.group].filter(Boolean).join(": ");
      groups.set(label, [...(groups.get(label) ?? []), section]);
    }
  }
  if (groups.size === 0) return null;
  return (
    <select className="wide" aria-label="Subcategory" value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">All subcategories</option>
      {[...groups].map(([label, sections]) => (
        <optgroup key={label} label={label}>
          {sections.map(({ path, name }) => <option key={path} value={path}>{name}</option>)}
        </optgroup>
      ))}
    </select>
  );
}
