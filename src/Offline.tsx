/// <reference types="vite/client" />
import { useRef, useSyncExternalStore } from "react";
import { CloudCheck, Download, X } from "lucide-react";
import { isHomeScreen, isIOS } from "./permissions";

type InstallEvent = Event & { prompt: () => Promise<unknown> };
type Status = "Saving offline…" | "Ready offline" | "Online only";
let status: Status = "Saving offline…";
let prompt: InstallEvent | undefined;
let installed = false;
const listeners = new Set<() => void>();
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
function notify() {
  listeners.forEach((fn) => fn());
}
function snapshot() {
  return status + Boolean(prompt) + installed;
}

function check(worker: ServiceWorker) {
  return new Promise<boolean>((resolve) => {
    const channel = new MessageChannel();
    const finish = (ok: boolean) => {
      clearTimeout(timer);
      channel.port1.close();
      resolve(ok);
    };
    const timer = setTimeout(() => finish(false), 30000);
    channel.port1.onmessage = (e) => finish(e.data === true);
    worker.postMessage("check-offline", [channel.port2]);
  });
}

let pending = false;
async function prepare() {
  if (pending) return;
  pending = true;
  try {
    const scope = new URL("./", location.href).href;
    const sw = navigator.serviceWorker;
    const registration = await sw.register("./sw.js", {
      scope,
      updateViaCache: "none",
    });
    const worker =
      registration.active || registration.installing || registration.waiting;
    if (!worker) throw new Error("No worker");
    if (worker.state !== "activated") {
      await new Promise<void>((resolve, reject) => {
        const changed = () => {
          if (worker.state !== "activated" && worker.state !== "redundant")
            return;
          worker.removeEventListener("statechange", changed);
          if (worker.state === "activated") resolve();
          else reject();
        };
        worker.addEventListener("statechange", changed);
        changed();
      });
    }
    status = (await check(worker)) ? "Ready offline" : "Online only";
  } catch {
    status = "Online only";
  } finally {
    pending = false;
    notify();
  }
}

// Listen before mounting React. A camera session or preview can hide setup.
export function startOffline() {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    prompt = event as InstallEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    installed = true;
    prompt = undefined;
    notify();
  });
  if (!import.meta.env.PROD || !navigator.serviceWorker) {
    status = "Online only";
    return;
  }
  void prepare();
  window.addEventListener("online", () => void prepare());
}

export function Offline() {
  useSyncExternalStore(subscribe, snapshot);
  const dialog = useRef<HTMLDialogElement>(null);
  const standalone = installed || isHomeScreen();
  const ready = status === "Ready offline";
  return (
    <>
      <button
        type="button"
        className="offline-button"
        onClick={() => dialog.current?.showModal()}
      >
        {ready ? <CloudCheck size={15} /> : <Download size={15} />}
        {ready && !standalone ? "Install · Ready offline" : status}
      </button>
      <dialog
        className="install-sheet"
        ref={dialog}
        aria-labelledby="install-title"
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div className="ar-sheet-title">
          <h2 id="install-title">
            {standalone ? "Offline sky" : "Install SkyViewer"}
          </h2>
          <button
            className="ar-icon"
            aria-label="Close offline guide"
            onClick={() => dialog.current?.close()}
          >
            <X size={19} />
          </button>
        </div>
        <strong role="status">{status}</strong>
        <p>
          {ready
            ? "The map, star catalog and city search are saved in this browser. Choose a city or enter coordinates if GPS is unavailable."
            : status === "Saving offline…"
              ? "Stay connected while the map and city list download."
              : "Offline storage is unavailable or the download didn’t finish. Check your connection and browser storage, then reload."}
        </p>
        {!standalone && (
          <>
            {prompt ? (
              <button
                className="primary-button"
                onClick={async () => {
                  const event = prompt;
                  prompt = undefined;
                  notify();
                  try {
                    await event?.prompt();
                  } catch {
                    /* Manual instructions remain available. */
                  }
                }}
              >
                Install SkyViewer
              </button>
            ) : (
              <p>
                {isIOS()
                  ? "In Safari, tap Share, then Add to Home Screen. Turn on Open as Web App if shown, then tap Add."
                  : "In your browser menu, choose Install SkyViewer or Add to Home screen if offered."}
              </p>
            )}
            <p>
              Before a trip, open the installed app while online and wait for{" "}
              <b>Ready offline</b>. Its storage may be separate from this
              browser.
            </p>
          </>
        )}
        <p>
          Clearing site data or running low on storage can remove offline files.
        </p>
      </dialog>
    </>
  );
}
