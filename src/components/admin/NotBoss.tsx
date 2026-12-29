import { useEffect, useRef } from "react";
import { useNavigate } from "@tanstack/react-router";

/**
 * What a Boss page shows someone who isn't the Boss: nothing, and takes them Home, once.
 * Not `<Navigate>`: that goes again on every redraw, and a page that reads its address redraws on every move, so
 * /admin/users sent members round for ever and froze their tab (2026-12-29).
 */
export function NotBoss() {
  const navigate = useNavigate();
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    void navigate({ to: "/", replace: true });
  }, [navigate]);
  return null;
}
