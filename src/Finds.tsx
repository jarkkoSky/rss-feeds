import { useEffect, useRef } from "react";
import type { Hit, Status, Watch } from "../shared/types.ts";
import { ago, price, siteName } from "./format.ts";

interface Props {
  hits: Hit[];
  watches: Watch[];
  status: Status;
  highlight: string | null;
  go: (url: string) => void;
}

export function Finds({ hits, watches, status, highlight, go }: Props) {
  const target = useRef<HTMLLIElement>(null);
  useEffect(() => {
    target.current?.scrollIntoView({ block: "center" });
  }, [highlight, hits]);

  return (
    <>
      <h1>Finds</h1>
      {status.devices === 0 && (
        <div className="notice">
          <p>Notifications are off, so new finds only show up here.</p>
          <button onClick={() => go("/?view=settings")}>Turn on</button>
        </div>
      )}
      {hits.length === 0 && (
        <div className="empty">
          <p>
            {watches.length === 0
              ? "Tell Hakuvahti what you are looking for, and matching listings will appear here."
              : "Nothing matches your watches yet. The sites are checked every 10 minutes."}
          </p>
          <button className="primary" onClick={() => go("/?view=watches")}>
            {watches.length === 0 ? "Add a watch" : "See your watches"}
          </button>
        </div>
      )}
      <ul className="finds">
        {hits.map((hit) => {
          const key = `${hit.source}:${hit.id}`;
          const chosen = key === highlight;
          return (
            <li key={key} ref={chosen ? target : undefined} className={chosen ? "chosen" : undefined}>
              <a href={hit.url} target="_blank" rel="noreferrer">
                {hit.image
                  ? <img src={hit.image} alt="" loading="lazy" referrerPolicy="no-referrer" />
                  : <span className="noimage" aria-hidden="true" />}
                <span className="what">
                  <strong>{hit.title}</strong>
                  <span className="price">{hit.kind === "buy" ? "Wanted" : price(hit.price)}</span>
                  <span className="quiet">
                    {[siteName(hit.source), hit.location, ago(hit.first_seen)].filter(Boolean).join(" · ")}
                  </span>
                  <span className="quiet">For {hit.watches.join(", ")}</span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </>
  );
}
