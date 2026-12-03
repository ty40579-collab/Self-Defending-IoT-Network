/**
 * App.tsx
 * ------------------------------------------------------------
 * Hash router + application shell. Nine routes, one chrome.
 */

import { useEffect, useState } from "react";
import "./styles/pages.css";
import { AppProvider } from "@/core/store";
import { PAGES, type PageId } from "@/core/config";
import { Shell } from "@/components/Shell";

import CommandCentre from "@/pages/CommandCentre";
import Monitoring from "@/pages/Monitoring";
import Threats from "@/pages/Threats";
import Devices from "@/pages/Devices";
import Defence from "@/pages/Defence";
import Recovery from "@/pages/Recovery";
import Events from "@/pages/Events";
import Health from "@/pages/Health";
import Intelligence from "@/pages/Intelligence";
import DatasetPage from "@/pages/Dataset";

function currentRoute(): PageId {
  const raw = window.location.hash.replace(/^#\/?/, "").split("?")[0];
  const match = PAGES.find(
    (p) => p.id === raw || p.path === `#/${raw}` || (raw === "" && p.id === "command"),
  );
  return (match?.id ?? "command") as PageId;
}

function Router() {
  const [page, setPage] = useState<PageId>(() => currentRoute());

  useEffect(() => {
    const onHash = () => {
      setPage(currentRoute());
      window.scrollTo({ top: 0, behavior: "auto" });
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const view = () => {
    switch (page) {
      case "monitoring":
        return <Monitoring />;
      case "threats":
        return <Threats />;
      case "devices":
        return <Devices />;
      case "defence":
        return <Defence />;
      case "recovery":
        return <Recovery />;
      case "events":
        return <Events />;
      case "health":
        return <Health />;
      case "intelligence":
        return <Intelligence />;
      case "dataset":
        return <DatasetPage />;
      default:
        return <CommandCentre />;
    }
  };

  return <Shell pageId={page}>{view()}</Shell>;
}

export default function App() {
  return (
    <AppProvider>
      <Router />
    </AppProvider>
  );
}
