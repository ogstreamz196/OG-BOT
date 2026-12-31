import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { outside, partOf, readOff } from "@/lib/maintenance";

/** Shows "Back soon" on a part the owner switched off. Looks when a page opens, never while somebody is typing on it. */
export function Maintenance({ children, frame = false }: { children: ReactNode; frame?: boolean }) {
  const { pathname } = useLocation();
  const [off, setOff] = useState<string[]>([]);
  // Two of these are on screen: one round the whole site, one inside the signed-in frame (`frame`). Only one answers for a page.
  const part = outside(pathname) === frame ? undefined : partOf(pathname);
  useEffect(() => {
    let here = true;
    if (part) void readOff().then((l) => here && setOff(l));
    return () => {
      here = false;
    };
  }, [pathname, part]);
  if (!part || !off.includes(part)) return <>{children}</>;
  return (
    <section className="mx-auto flex min-h-[60dvh] max-w-xl flex-col items-center justify-center px-6 py-16 text-center">
      <h1 className="text-3xl font-black text-foreground">Back soon</h1>
      <p className="mt-3 text-muted-foreground">We're working on this page. Everything else is running as usual, and nothing you saved is lost.</p>
      <Link to="/" className="mt-8 rounded-xl bg-primary px-6 py-3 font-bold text-primary-foreground">
        Back to Home
      </Link>
    </section>
  );
}
