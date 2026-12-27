// OG B0T's music videos (components/videos/MusicVideosPage.tsx): 18+, website only.
import { createFileRoute } from "@tanstack/react-router";
import { Capacitor } from "@capacitor/core";
import { ComingBackSoonPage } from "@/components/ComingBackSoon";
import { MusicVideosPage } from "@/components/videos/MusicVideosPage";

export const Route = createFileRoute("/_authenticated/videos")({
  head: () => ({
    meta: [{ title: "Music videos | OG B0T" }, { name: "robots", content: "noindex" }],
  }),
  component: () =>
    Capacitor.isNativePlatform() ? <ComingBackSoonPage name="This page" /> : <MusicVideosPage />,
});
