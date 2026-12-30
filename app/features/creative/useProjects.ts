import { useCallback, useEffect, useState } from "react";
import { listProjects, PROJECTS_EVENT_NAME, type Project } from "./projects";

export function useProjects() {
  const [projects, setProjects] = useState<Project[]>([]);
  const refresh = useCallback(() => setProjects(listProjects()), []);
  useEffect(() => {
    const timer = window.setTimeout(refresh, 0);
    window.addEventListener("storage", refresh);
    window.addEventListener("pageshow", refresh);
    window.addEventListener(PROJECTS_EVENT_NAME, refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("storage", refresh);
      window.removeEventListener("pageshow", refresh);
      window.removeEventListener(PROJECTS_EVENT_NAME, refresh);
    };
  }, [refresh]);
  return { projects, refresh };
}
