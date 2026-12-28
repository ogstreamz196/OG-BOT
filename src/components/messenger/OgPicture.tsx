import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { myOgPictures, ogPictureUrl } from "@/lib/og-picture.functions";
import { pictureMark } from "@/lib/og-picture";
import { cleanOnlyApp } from "@/sub-apps/current";
import { writeStored } from "@/lib/safe-storage";

const seenKey = (user: string) => `og-pictures-seen:${user}`;
function seen(user: string): string[] {
  try {
    const v = JSON.parse(window.localStorage.getItem(seenKey(user)) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** Looks for finished pictures when the chat opens and every few minutes after. Each one is shown once on each device. */
export function useOgPictures(
  userId: string | null | undefined,
  onNew: (texts: string[]) => void,
): void {
  const load = useServerFn(myOgPictures);
  const { data } = useQuery({
    queryKey: ["og-pictures", userId],
    queryFn: () => load(),
    enabled: !!userId && !cleanOnlyApp(),
    refetchInterval: 3 * 60_000,
    refetchOnWindowFocus: true,
    staleTime: 60_000,
    retry: false,
  });
  const show = useRef(onNew);
  show.current = onNew;
  useEffect(() => {
    if (!userId || !data?.pictures.length) return;
    const had = seen(userId);
    const fresh = data.pictures.filter((p) => !had.includes(p.id));
    if (!fresh.length) return;
    show.current(fresh.map((p) => `${p.text}\n\n${pictureMark(p.id)}`));
    writeStored(seenKey(userId), JSON.stringify([...had, ...fresh.map((p) => p.id)].slice(-200)));
  }, [data, userId]);
}

/** One picture in the chat. Its link is private to the member and is asked for again when it runs out. */
export function OgPicture({ id }: { id: string }) {
  const link = useServerFn(ogPictureUrl);
  const { data, isPending } = useQuery({
    queryKey: ["og-picture", id],
    queryFn: () => link({ data: { id } }),
    staleTime: 50 * 60_000,
    gcTime: 50 * 60_000,
  });
  if (isPending)
    return (
      <div
        role="status"
        aria-label="Loading the picture"
        className="mt-1 aspect-square w-full max-w-xs animate-pulse rounded-2xl bg-muted"
      />
    );
  if (!data?.url)
    return (
      <p className="px-1.5 text-xs text-muted-foreground">This picture isn't here any more.</p>
    );
  return (
    <a href={data.url} target="_blank" rel="noreferrer" className="mt-1 block w-fit">
      <img
        src={data.url}
        alt="The picture OG B0T made for you"
        className="max-h-96 w-auto max-w-full rounded-2xl border border-border"
      />
    </a>
  );
}
