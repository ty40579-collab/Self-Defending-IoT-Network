/**
 * core/store.tsx
 * ------------------------------------------------------------
 * Application-wide shell state:
 *  - backend reachability (live / offline / unknown)
 *  - SIMULATION switch — when enabled, protection actions are
 *    recorded locally and labelled SIMULATED. They are never
 *    labelled confirmed: only a successful backend response
 *    can do that.
 *  - toast notifications
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { API_BASE, HEALTH_POLL_MS } from "./config";
import { probe, setOperatorToken, hasOperatorToken } from "./api";

export type BackendState = "unknown" | "online" | "offline";

export interface Toast {
  id: number;
  tone: "ok" | "warn" | "error" | "info";
  title: string;
  body?: string;
}

interface AppCtx {
  backend: BackendState;
  backendBase: string;
  lastCheck: number | null;
  recheck: () => void;
  simulation: boolean;
  setSimulation: (v: boolean) => void;
  toasts: Toast[];
  notify: (t: Omit<Toast, "id">) => void;
  dismiss: (id: number) => void;
  reducedMotion: boolean;
  operatorTokenSet: boolean;
  updateOperatorToken: (token: string) => void;
}

const Ctx = createContext<AppCtx | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [backend, setBackend] = useState<BackendState>("unknown");
  const [lastCheck, setLastCheck] = useState<number | null>(null);
  const [simulation, setSimulation] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [operatorTokenSet, setOperatorTokenSet] = useState(false);
  const seq = useRef(0);

  const updateOperatorToken = useCallback((token: string) => {
    setOperatorToken(token);
    setOperatorTokenSet(hasOperatorToken());
  }, []);

  const recheck = useCallback(() => {
    void probe().then((ok) => {
      setBackend(ok ? "online" : "offline");
      setLastCheck(Date.now());
    });
  }, []);

  useEffect(() => {
    recheck();
    const t = window.setInterval(recheck, HEALTH_POLL_MS);
    return () => window.clearInterval(t);
  }, [recheck]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setReducedMotion(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  const dismiss = useCallback((id: number) => {
    setToasts((list) => list.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (t: Omit<Toast, "id">) => {
      const id = ++seq.current;
      setToasts((list) => [...list, { ...t, id }].slice(-4));
      window.setTimeout(() => dismiss(id), t.tone === "error" ? 9000 : 6000);
    },
    [dismiss],
  );

  const value = useMemo<AppCtx>(
    () => ({
      backend,
      backendBase: API_BASE || "same origin",
      lastCheck,
      recheck,
      simulation,
      setSimulation,
      toasts,
      notify,
      dismiss,
      reducedMotion,
      operatorTokenSet,
      updateOperatorToken,
    }),
    [backend, lastCheck, recheck, simulation, toasts, notify, dismiss, reducedMotion, operatorTokenSet, updateOperatorToken],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useApp must be used inside <AppProvider>");
  return ctx;
}
