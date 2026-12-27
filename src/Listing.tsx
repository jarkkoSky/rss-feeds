import type { ReactNode } from "react";
import type { Item } from "../shared/types.ts";
import { ago, price, siteName } from "./format.ts";

export function Listing({ item, children }: { item: Item; children?: ReactNode }) {
  return (
    <a href={item.url} target="_blank" rel="noreferrer">
      {item.image
        ? <img src={item.image} alt="" loading="lazy" referrerPolicy="no-referrer" />
        : <span className="noimage" aria-hidden="true" />}
      <span className="what">
        <strong>{item.title}</strong>
        <span className="price">
          {!item.available ? "Sold or removed" : item.kind === "buy" ? "Wanted" : price(item.price)}
        </span>
        <span className="quiet">
          {[siteName(item.source), item.location, ago(item.first_seen)].filter(Boolean).join(" · ")}
        </span>
        {children}
      </span>
    </a>
  );
}
