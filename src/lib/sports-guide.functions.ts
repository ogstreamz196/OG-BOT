import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type SportsGuidePost = {
  id: string;
  telegram_message_id: number;
  raw_text: string;
  sport_category: string;
  event_time: string | null;
  posted_at: string;
};

export type SportsGuideHub = {
  owned: boolean;
  coinPrice: number | null;
  balance: number;
  telegramLinked: boolean;
  posts: SportsGuidePost[];
  reminders: string[]; // post ids
  /** When the newest listing came in, null when it isn't known: shown before buying too, so nobody unlocks a quiet guide unawares. */
  latestAt: string | null;
};

export const getSportsGuideHub = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<SportsGuideHub> => {
    const { supabase, userId } = context;
    const [{ data: owned, error: ownedError }, item, profile] = await Promise.all([
      supabase.rpc("has_sports_guide_access", { _user: userId }),
      supabase
        .from("store_items")
        .select("coin_price")
        .eq("slug", "og-sports-guide-access")
        .maybeSingle(),
      supabase
        .from("profiles")
        .select("coin_balance, telegram_chat_id")
        .eq("id", userId)
        .maybeSingle(),
    ]);
    // "Couldn't check" is never "locked": someone who owns it must not be offered it again.
    if (ownedError) throw new Error("The guide didn't load. Try again.");
    // The locked page shows a price and a balance to buy with: never a made-up 0.
    if (!owned && (item.error || profile.error))
      throw new Error("The guide didn't load. Try again.");
    let posts: SportsGuidePost[] = [];
    let reminders: string[] = [];
    if (owned) {
      const [p, r] = await Promise.all([
        supabase
          .from("sports_guide_posts")
          .select("id, telegram_message_id, raw_text, sport_category, event_time, posted_at")
          .order("posted_at", { ascending: false })
          .limit(500),
        supabase
          .from("sports_guide_reminders")
          .select("post_id")
          .eq("user_id", userId)
          .is("sent_at", null),
      ]);
      if (p.error || r.error) throw new Error("The guide didn't load. Try again.");
      posts = (p.data ?? []) as SportsGuidePost[];
      reminders = (r.data ?? []).map((x) => x.post_id);
    }
    let latestAt: string | null = posts[0]?.posted_at ?? null;
    if (!latestAt) {
      try {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data } = await supabaseAdmin
          .from("sports_guide_posts")
          .select("posted_at")
          .order("posted_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        latestAt = data?.posted_at ?? null;
      } catch {
        /* unknown: say nothing */
      }
    }
    return {
      latestAt,
      owned: !!owned,
      coinPrice: item.data?.coin_price ?? null,
      balance: Number(profile.data?.coin_balance ?? 0),
      telegramLinked: !!profile.data?.telegram_chat_id,
      posts,
      reminders,
    };
  });

export const syncSportsGuide = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: owned, error } = await supabase.rpc("has_sports_guide_access", { _user: userId });
    if (error) throw new Error("Couldn't check for new listings. Try again.");
    if (!owned) throw new Error("Unlock Sports Guide first");
    const { sweepDeletedSportsGuidePosts } = await import("./sports-guide.server");
    const removed = await sweepDeletedSportsGuidePosts();
    return { removed };
  });

export const toggleSportsGuideReminder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) =>
    z.object({ postId: z.string().uuid(), leadMinutes: z.number().int().min(5).max(120) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const failed = "Couldn't change that reminder. Try again.";
    const { data: owned, error: ownedError } = await supabase.rpc("has_sports_guide_access", {
      _user: userId,
    });
    if (ownedError) throw new Error(failed);
    if (!owned) throw new Error("Unlock Sports Guide first");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const existing = await supabaseAdmin
      .from("sports_guide_reminders")
      .select("id")
      .eq("user_id", userId)
      .eq("post_id", data.postId)
      .maybeSingle();
    if (existing.error) throw new Error(failed);
    if (existing.data) {
      const { error } = await supabaseAdmin
        .from("sports_guide_reminders")
        .delete()
        .eq("id", existing.data.id);
      if (error) throw new Error(failed);
      return { on: false };
    }
    const [{ data: post, error: postError }, { data: prof, error: profError }] = await Promise.all([
      supabaseAdmin
        .from("sports_guide_posts")
        .select("event_time, posted_at")
        .eq("id", data.postId)
        .maybeSingle(),
      supabaseAdmin.from("profiles").select("telegram_chat_id").eq("id", userId).maybeSingle(),
    ]);
    if (postError || profError) throw new Error(failed);
    if (!prof?.telegram_chat_id) throw new Error("Link Telegram in Settings to get reminders");
    if (!post?.event_time) throw new Error("This post has no kick-off time");
    const { eventInstant } = await import("./sports-guide.server");
    const at = eventInstant(post.posted_at, post.event_time);
    const remindAt = new Date(at.getTime() - data.leadMinutes * 60_000);
    if (at.getTime() < Date.now()) throw new Error("This event has already started");
    const { error } = await supabaseAdmin.from("sports_guide_reminders").insert({
      user_id: userId,
      post_id: data.postId,
      remind_at: remindAt < new Date() ? new Date().toISOString() : remindAt.toISOString(),
    });
    if (error) throw new Error(error.message);
    return { on: true, remindAt: remindAt.toISOString() };
  });
