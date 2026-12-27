import { useEffect, useState } from "react";
import { SOURCES, type Status } from "../shared/types.ts";
import { api } from "./api.ts";
import { ago } from "./format.ts";
import { type PushState, pushState, turnOff, turnOn } from "./push.ts";

export function Settings({ status, reload }: { status: Status; reload: () => Promise<void> }) {
  const [state, setState] = useState<PushState | null>(null);
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => void pushState().then(setState), []);

  async function act(action: () => Promise<unknown>, done: string) {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      setMessage({ text: done, bad: false });
    } catch (problem) {
      setMessage({ text: (problem as Error).message, bad: true });
    }
    setState(await pushState());
    await reload();
    setBusy(false);
  }

  return (
    <>
      <h1>Settings</h1>
      <section>
        <h2>Notifications on this device</h2>
        {state === "install" && (
          <>
            <p>iPhone allows notifications only for apps on the Home Screen. In Safari:</p>
            <ol>
              <li>Tap the Share button.</li>
              <li>Choose “Add to Home Screen”.</li>
              <li>Open Hakuvahti from its new icon, sign in, and come back to this page.</li>
            </ol>
          </>
        )}
        {state === "unsupported" && <p>This browser cannot receive push notifications.</p>}
        {state === "blocked" && (
          <p>Notifications are blocked. Allow them for Hakuvahti in the device's settings, then reopen the app.</p>
        )}
        {state === "off" && (
          <button className="primary" disabled={busy}
            onClick={() => act(() => turnOn(status.vapidPublicKey), "Notifications are on.")}>
            Turn on notifications
          </button>
        )}
        {state === "on" && (
          <div className="row">
            <button className="primary" disabled={busy}
              onClick={() => act(api.testPush, "Test sent. It should arrive in a few seconds.")}>
              Send a test
            </button>
            <button disabled={busy} onClick={() => act(turnOff, "Notifications are off.")}>Turn off</button>
          </div>
        )}
        {message && <p className={message.bad ? "error" : "quiet"} role="status">{message.text}</p>}
      </section>
      <section>
        <h2>Sites</h2>
        <ul className="sites">
          {SOURCES.map(({ id, name, url }) => {
            const site = status.sources.find((entry) => entry.source === id);
            return (
              <li key={id}>
                <a href={url} target="_blank" rel="noreferrer">{name}</a>
                {!site ? <span className="quiet">Not checked yet</span>
                  : site.failures > 0 ? <span className="error">Failing: {site.last_error}</span>
                  : <span className="quiet">Checked {ago(site.last_ok!)}</span>}
              </li>
            );
          })}
        </ul>
        <p className="quiet">Each site is checked every 10 minutes.</p>
      </section>
    </>
  );
}
