import { api } from "./api.ts";

export type PushState = "install" | "unsupported" | "blocked" | "off" | "on";

const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export async function pushState(): Promise<PushState> {
  // On iPhone the push API exists only inside an app added to the Home Screen.
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return isIos ? "install" : "unsupported";
  if (Notification.permission === "denied") return "blocked";
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ? "on" : "off";
}

/** Must run straight from a tap: iOS refuses the permission prompt otherwise. */
export async function turnOn(vapidPublicKey: string): Promise<void> {
  if ((await Notification.requestPermission()) !== "granted")
    throw new Error("Notifications were not allowed. You can change this in the phone's settings.");
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: vapidPublicKey,
  });
  await api.subscribe(subscription);
}

export async function turnOff(): Promise<void> {
  const subscription = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
  if (!subscription) return;
  await api.unsubscribe(subscription.endpoint);
  await subscription.unsubscribe();
}

/** Tells the server again about this device, in case the browser renewed it. */
export async function refresh(): Promise<void> {
  if (!("serviceWorker" in navigator)) return;
  const registration = await navigator.serviceWorker.register("/sw.js");
  const subscription = await registration.pushManager?.getSubscription();
  if (subscription) await api.subscribe(subscription);
}
