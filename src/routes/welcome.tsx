import { ForgotPasswordDialog } from "@/components/auth/ForgotPasswordDialog";
import { markSignInLanding } from "@/lib/after-sign-in";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
// 160px WebP of the OG-STREAMZ PRESENTZ logo (11KB), shown at 24-56px.
import ogStreamzLogo from "@/assets/og-streamz-presentz-160.webp";
import { Capacitor } from "@capacitor/core";
import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactElement,
} from "react";
import { Music2, Sparkles, Loader2, Headphones, Wand2, Pencil, Eye, EyeOff } from "lucide-react";
import { EditableContent } from "@/components/admin/EditableContent";
import {
  AdminEditModeProvider,
  AdminEditModeToggle,
  useAdminEditMode,
} from "@/components/admin/AdminEditMode";
import { useRole } from "@/hooks/use-role";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";

import { lovable } from "@/integrations/lovable";
import { onHub, signInOnHub } from "@/integrations/supabase/hub-auth";
import { getDeviceId } from "@/lib/device-id";
import { checkDeviceAccountAllowed } from "@/lib/device-limit.functions";
import { supabase } from "@/integrations/supabase/client";
import { sameSitePath } from "@/lib/safe-next";
import { toast } from "sonner";
import { ogBotLogo } from "@/assets/ogbot-logo";
import { modeArt } from "@/assets/mode-art";
import { FamilyAppCards } from "@/components/home/FamilyAppCards";
import { PrintingCard } from "@/components/home/PrintingCard";
import masterLogo from "@/assets/og-bot-master-logo-900.webp";
import { DangerDoor, DangerGlow, DangerStamp } from "@/components/welcome/DangerDoor";
import { ModeCard } from "@/components/welcome/ModeCard";
import { APP_CUSS_CARD } from "@/lib/app-cuss-copy";
import { OgPowers } from "@/components/welcome/OgPowers";
import { SHARE_IMAGE, WELCOME_HEAD } from "@/lib/seo";
import { onMusicHost } from "@/lib/seo-host";
import { WelcomeBackdrop } from "@/components/layout/WelcomeBackdrop";
import { BackgroundMusicHeaderControl } from "@/components/PersistentBackgroundMusic";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { CommunityShowcase } from "@/components/welcome/CommunityShowcase";
import { GuestBattle } from "@/components/welcome/GuestBattle";
import { AgeDialog } from "@/components/age/AgeDialog";
import { AGE_CLOSED, askAge, useAge } from "@/hooks/use-age";
import {
  GuestStudio,
  guestCreationAvailable,
  startGuestCreation,
} from "@/components/welcome/GuestStudio";
import { useServerFn } from "@tanstack/react-start";
import { signInWithIdentifier } from "@/lib/identifier-signin.functions";
import { devPinSignIn } from "@/lib/dev-pin.functions";
import { isDevPinUser } from "@/lib/dev-pin";
import { WelcomeSeoFallback } from "@/components/seo/WelcomeSeoFallback";
import { DodgyLogo } from "@/components/welcome/DodgyLogo";
import type { WizardDraft, WizardResult } from "@/components/library/CreateNowWizard";
import { GUEST_PENDING_SONG_KEY } from "@/lib/guest-pending-song";
import { useSignalsPortal } from "@/hooks/use-signals-portal";
import { useCarromLink } from "@/hooks/use-carrom-link";
import { useSettings } from "@/hooks/use-settings";
import { currentSubApp, useSubApp } from "@/sub-apps/current";
import { SubAppLanding } from "@/sub-apps/SubAppLanding";
import { MusicLanding } from "@/sub-apps/MusicLanding";
import { moveToHub, shouldMoveToHub } from "@/sub-apps/hub-move";

// The song wizard is a pop-up: it loads once the page is idle (or on first
// open), not before the landing page can paint.
const loadWizard = () => import("@/components/library/CreateNowWizard");
const CreateNowWizard = lazy(() => loadWizard().then((m) => ({ default: m.CreateNowWizard })));

function OgBotLogo({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <img
      src={ogBotLogo.small}
      alt="OG B0T"
      width={512}
      height={512}
      decoding="async"
      className={`inline-block aspect-square shrink-0 rounded-xl object-contain object-center align-middle shadow-glow ${className}`}
    />
  );
}

const welcomeHead = () => (onMusicHost() ? WELCOME_HEAD.music : WELCOME_HEAD.main);

export const Route = createFileRoute("/welcome")({
  ssr: false,
  // Crawlers get the landing copy as HTML; people get the real page on load.
  pendingComponent: WelcomeSeoFallback,
  component: WelcomePage,
  head: () => ({
    meta: [
      { title: welcomeHead().title },
      { name: "description", content: welcomeHead().description },
      { property: "og:title", content: welcomeHead().title },
      { property: "og:description", content: welcomeHead().description },
      { name: "twitter:title", content: welcomeHead().title },
      { name: "twitter:description", content: welcomeHead().description },
      { property: "og:image", content: SHARE_IMAGE },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: "0G F0RUM badge" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: SHARE_IMAGE },
    ],
  }),
});

// Apple sign-in was removed on the owner's say-so (2026-11-28); Google is the only social sign-in.
type OAuthProvider = "google";

function useIsNativeApp() {
  const [native, setNative] = useState(() => Capacitor.isNativePlatform());
  useEffect(() => {
    setNative(Capacitor.isNativePlatform());
  }, []);
  return native;
}

const PENDING_REF_KEY = "og_pending_ref";

function safeRelativeNext(): string | null {
  if (typeof window === "undefined") return null;
  const raw = sameSitePath(new URLSearchParams(window.location.search).get("next"));
  if (!raw) return null;
  // Legacy or auth-only paths would 404 or loop after sign-in — send home.
  const path = raw.split(/[?#]/)[0].replace(/\/+$/, "").toLowerCase();
  const legacy = [
    "",
    "/dashboard",
    "/home",
    "/welcome",
    "/login",
    "/signin",
    "/signup",
    "/auth",
    "/auth/callback",
  ];
  if (legacy.includes(path)) return null;
  return raw;
}

function useRedirectIfSignedIn() {
  const navigate = useNavigate();
  useEffect(() => {
    // Capture a referral UUID or OG Leader code for the post-signup claim.
    if (typeof window !== "undefined") {
      const ref = new URLSearchParams(window.location.search).get("ref");
      const normalizedRef = ref?.trim().toUpperCase();
      const validUuid = !!ref && /^[0-9a-f-]{36}$/i.test(ref);
      const validCode = !!normalizedRef && /^(?:OG-)?[A-Z0-9]{3,32}$/.test(normalizedRef);
      if ((validUuid || validCode) && ref && normalizedRef) {
        const stored = validUuid ? ref.toLowerCase() : normalizedRef;
        try {
          localStorage.setItem(PENDING_REF_KEY, stored);
        } catch {
          /* ignore */
        }
      }
    }
    let cancelled = false;
    // Read ?next= at sign-in time: cards set it after the page has opened.
    const go = () => {
      // Signed in: straight to the Music hub with its red Create button (the
      // Boss, 2026-11-24), unless a page asked for somewhere else.
      // A sub app goes to its own start page instead (OG Signals: /signals).
      const home = currentSubApp()?.home ?? "/library";
      const target = safeRelativeNext() ?? home;
      if (target === home) navigate({ to: home, replace: true });
      else window.location.replace(target);
    };
    // Guest (anonymous) sessions belong on this page, so they don't redirect.
    supabase.auth.getSession().then(({ data }) => {
      if (!cancelled && data.session && !data.session.user.is_anonymous) go();
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (cancelled) return;
      if (
        (event === "SIGNED_IN" || event === "INITIAL_SESSION") &&
        session &&
        !session.user.is_anonymous
      ) {
        go();
      }
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [navigate]);
}

function useOAuthSignIn() {
  const navigate = useNavigate();
  const [pending, setPending] = useState<OAuthProvider | null>(null);

  const signIn = useCallback(
    async (provider: OAuthProvider) => {
      setPending(provider);
      try {
        const next = safeRelativeNext();
        // Preserve `next` across a full-page OAuth round-trip so we return to
        // /welcome with the same param and can forward the user to their
        // original destination (e.g. the MCP consent URL) after sign-in.
        const isNativeApp = Boolean(
          (
            window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }
          ).Capacitor?.isNativePlatform?.(),
        );
        // Always finish the provider flow in the browser, outside Android's app-link
        // path. The return screen can then explicitly open even unverified APKs.
        const redirectUri = isNativeApp
          ? `${window.location.origin}/sign-in-return${next ? `?next=${encodeURIComponent(next)}` : ""}`
          : next
            ? `${window.location.origin}/welcome?next=${encodeURIComponent(next)}`
            : // The sign-in broker only returns to the plain address; the home
              // page then sends them on to the Music hub (after-sign-in.ts).
              window.location.origin;
        if (!next && !isNativeApp) markSignInLanding();
        const result = onHub()
          ? await signInOnHub(provider, redirectUri)
          : await lovable.auth.signInWithOAuth(provider, {
              redirect_uri: redirectUri,
              extraParams: provider === "google" ? { prompt: "select_account" } : undefined,
            });
        if (result.error) {
          const raw = (result.error.message ?? "").toLowerCase();
          const transient =
            raw.includes("authorization code") ||
            raw.includes("code verifier") ||
            raw.includes("pkce");
          if (!transient) toast.error(result.error.message || `${provider} sign-in failed`);
          return;
        }
        if (result.redirected) return;
        if (next) window.location.replace(next);
        else navigate({ to: currentSubApp()?.home ?? "/library", replace: true });
      } catch (e) {
        const raw = (e instanceof Error ? e.message : "").toLowerCase();
        const transient =
          raw.includes("authorization code") ||
          raw.includes("code verifier") ||
          raw.includes("pkce");
        if (!transient) toast.error(e instanceof Error ? e.message : "Sign-in failed");
      } finally {
        setPending(null);
      }
    },
    [navigate],
  );

  return { signIn, pending };
}

function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 48 48" aria-hidden xmlns="http://www.w3.org/2000/svg">
      <path
        fill="#FFC107"
        d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"
      />
      <path
        fill="#FF3D00"
        d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238C29.211 35.091 26.715 36 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.611 20.083H42V20H24v8h11.303c-.792 2.237-2.231 4.166-4.087 5.571.001-.001.002-.001.003-.002l6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"
      />
    </svg>
  );
}

type Device = {
  key: string;
  label: string;
  provider: OAuthProvider;
  Icon: (p: { className?: string }) => ReactElement;
  iconClass?: string;
};

const PRIMARY_DEVICES: Device[] = [
  { key: "google", label: "Continue with Google", provider: "google", Icon: GoogleIcon },
];

function AuthButtons({ initialTab }: { size?: "lg" | "xl"; initialTab?: AuthTab }) {
  const { signIn, pending } = useOAuthSignIn();
  const native = useIsNativeApp();
  // Separate Sign in and Create account: signing in never creates an account,
  // so a typo in a username or password can't leave someone with a duplicate.
  const [tab, setTab] = useState<AuthTab>(initialTab ?? (native ? "signup" : "signin"));
  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);
  const [busy, setBusy] = useState(false);

  return (
    <div className="mx-auto w-full max-w-md font-auth-body">
      <div className="flex items-center gap-3">
        <OgBotLogo className="h-9 w-9 shrink-0 rounded-xl shadow-glow" />
        <h2 className="font-auth-display text-2xl uppercase leading-none text-foreground">
          {tab === "signin" ? "Welcome back" : "Join the crew"}
        </h2>
      </div>

      {!native && (
        <>
          <div className="mt-2.5 grid grid-cols-1 gap-2">
            {PRIMARY_DEVICES.map((d) => (
              <Button
                key={d.key}
                type="button"
                variant="outline"
                onClick={() => signIn(d.provider)}
                disabled={pending !== null || busy}
                aria-label={d.label}
                className="h-11 min-w-0 justify-center gap-2 rounded-lg border-border/80 bg-secondary/75 px-3 text-sm font-semibold text-foreground hover:border-primary/60 hover:bg-secondary"
              >
                {pending === d.provider ? (
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
                ) : (
                  <GoogleIcon className="h-5 w-5 shrink-0" />
                )}
                <span className="truncate">Continue with Google</span>
              </Button>
            ))}
          </div>
          <div className="relative">
            <Separator className="my-2.5" />
            <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-card px-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              or
            </span>
          </div>
        </>
      )}

      <EmailAuthPanel
        tab={tab}
        disabled={pending !== null}
        busy={busy}
        setBusy={setBusy}
        onSwitch={setTab}
      />

      <p className="mt-2 text-center text-sm text-muted-foreground">
        {tab === "signin" ? "Don't have an account? " : "Already have an account? "}
        <button
          type="button"
          disabled={busy}
          onClick={() => setTab(tab === "signin" ? "signup" : "signin")}
          className="min-h-0 py-1 font-bold text-foreground underline-offset-4 hover:underline"
        >
          {tab === "signin" ? "Create one" : "Sign in"}
        </button>
      </p>
    </div>
  );
}

/** Usernames become a deterministic hidden address so no inbox is needed. */
const USERNAME_DOMAIN = "ogstreamz.app";
const normalizeHandle = (v: string) =>
  v
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "");
const toLoginEmail = (v: string) =>
  v.includes("@") ? v.trim() : `${normalizeHandle(v)}@${USERNAME_DOMAIN}`;

type AuthTab = "signin" | "signup";

const AUTH_INPUT =
  "h-11 rounded-lg border-2 border-border bg-surface px-3 font-auth-body text-base text-foreground placeholder:text-sm placeholder:text-muted-foreground/70 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/35";

function EmailAuthPanel({
  tab,
  disabled,
  busy,
  setBusy,
  onSwitch,
}: {
  tab: AuthTab;
  disabled?: boolean;
  busy: boolean;
  setBusy: (v: boolean) => void;
  onSwitch: (tab: AuthTab) => void;
}) {
  const native = useIsNativeApp();
  const [email, setEmail] = useState("");
  // Create account asks for both (the Boss, 2026-11-28): a username to sign in with, and a real email.
  const [contact, setContact] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const signInByName = useServerFn(signInWithIdentifier);
  const signInDev = useServerFn(devPinSignIn);
  // OG Signals copies each login into the hub's database as people sign in or join (hub-move.ts).
  const subApp = useSubApp();
  // A mistyped sign-in password must never carry over into a new account.
  useEffect(() => {
    setPassword("");
    setConfirm("");
  }, [tab]);
  const switchTab = onSwitch;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const handle = email.trim();
    const isEmail = handle.includes("@");
    const toHub = () => {
      if (shouldMoveToHub(subApp, handle, password)) moveToHub(handle, password);
    };
    const usernameOff = native
      ? "Username sign-in is unavailable right now. Please try again shortly."
      : "Username sign-in is switched off right now — use Google, or try again shortly.";

    if (tab === "signin") {
      if (!handle) {
        toast.error("Enter your username or email");
        return;
      }
      if (!password) {
        toast.error("Enter your password");
        return;
      }
      setBusy(true);
      try {
        // 0) The dev username + the dev PIN (the same in every OGSTREAMZ app).
        if (isDevPinUser(handle)) {
          const res = await signInDev({ data: { username: handle, pin: password } });
          if (!res.ok) {
            toast.error(res.message);
            return;
          }
          const { error } = await supabase.auth.setSession({
            access_token: res.access_token,
            refresh_token: res.refresh_token,
          });
          if (error) throw error;
          toast.success("Welcome back, D.EV!");
          return;
        }
        // 1) Email, or the username the account was created with.
        const direct = await supabase.auth.signInWithPassword({
          email: toLoginEmail(handle),
          password,
        });
        if (!direct.error) {
          toHub();
          toast.success("Welcome back!");
          return;
        }
        const msg = (direct.error.message ?? "").toLowerCase();
        if (msg.includes("disabled")) {
          toast.error(usernameOff);
          return;
        }
        const wrong = msg.includes("invalid login credentials") || msg.includes("user not found");
        if (!wrong) throw direct.error;
        // 2) A username they changed to, or their VIP ID: looked up on the server.
        if (!isEmail) {
          const res = await signInByName({ data: { identifier: handle, password } });
          if (res.ok) {
            const { error } = await supabase.auth.setSession({
              access_token: res.access_token,
              refresh_token: res.refresh_token,
            });
            if (error) throw error;
            toHub();
            toast.success("Welcome back!");
            return;
          }
          if (res.reason === "too_many") {
            toast.error("Too many tries. Wait a few minutes, or reset your password.");
            return;
          }
        }
        toast.error("Wrong username or password. Check them and try again.", {
          description: "New to OG Streamz? Create an account instead.",
          action: { label: "Create account", onClick: () => switchTab("signup") },
        });
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Something went wrong");
      } finally {
        setBusy(false);
      }
      return;
    }

    // Create account: a username and a real email are both required (the Boss, 2026-11-28:
    // "both require username, username requires email"). The account signs in with the
    // username (its hidden placeholder address); the email is confirmed straight after, and
    // username sign-in keeps working through the server lookup once it is.
    if (isEmail) {
      toast.error("Choose a username here. Your email goes in the box below.");
      return;
    }
    if (normalizeHandle(handle).length < 3) {
      toast.error("Pick a username with at least 3 letters or numbers");
      return;
    }
    const contactEmail = contact.trim();
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail) ||
      contactEmail.toLowerCase().endsWith(`@${USERNAME_DOMAIN}`)
    ) {
      toast.error("Enter your email address");
      return;
    }
    if (password.length < 6) {
      toast.error("Password must be at least 6 characters");
      return;
    }
    if (password !== confirm) {
      toast.error("Passwords don't match");
      return;
    }
    const loginEmail = toLoginEmail(handle);
    const taken = () =>
      toast.error("That username is already taken.", {
        description: "If it's yours, sign in instead.",
        action: { label: "Sign in", onClick: () => switchTab("signin") },
      });

    setBusy(true);
    try {
      // Device limit: max 2 accounts per device (blocks free-coin farming).
      const deviceId = getDeviceId();
      if (deviceId) {
        const check = await checkDeviceAccountAllowed({ data: { deviceId } });
        if (!check.allowed) {
          toast.error("This device already has 2 accounts — sign in to one of them.", {
            action: { label: "Sign in", onClick: () => switchTab("signin") },
          });
          return;
        }
      }

      const signUp = await supabase.auth.signUp({
        email: loginEmail,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/welcome`,
          data: { display_name: isEmail ? handle.split("@")[0] : normalizeHandle(handle) },
        },
      });
      if (signUp.error) {
        const upMsg = (signUp.error.message ?? "").toLowerCase();
        if (upMsg.includes("already registered") || upMsg.includes("already been registered")) {
          taken();
          return;
        }
        if (upMsg.includes("password should be at least")) {
          toast.error(signUp.error.message);
          return;
        }
        if (upMsg.includes("disabled")) {
          toast.error(usernameOff);
          return;
        }
        throw signUp.error;
      }
      if (signUp.data.user?.identities?.length === 0) {
        taken();
        return;
      }
      toHub();
      // Attach the real email: Supabase emails a confirmation link to it.
      const added = signUp.data.session
        ? await supabase.auth.updateUser(
            { email: contactEmail },
            { emailRedirectTo: `${window.location.origin}/` },
          )
        : { error: new Error("no session") };
      if (added.error) {
        toast.success("Account created — welcome to OG Streamz!", {
          description:
            "We couldn't add your email just now. We'll ask for it again next time you sign in.",
        });
      } else {
        toast.success("Account created — welcome to OG Streamz!", {
          description: `Check ${contactEmail} and tap the link to confirm your email.`,
        });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <form onSubmit={submit} className="space-y-2.5" id="wc-auth-panel">
        <div className="space-y-1">
          <Label
            htmlFor="wc-email"
            className="block text-left text-sm font-semibold text-foreground"
          >
            {tab === "signin" ? "Username, email or PRO ID" : "Choose a username"}
          </Label>
          <Input
            id="wc-email"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder={tab === "signin" ? "e.g. kingbrian or OGKINGBRIAN" : "e.g. kingbrian"}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={AUTH_INPUT}
            disabled={busy || disabled}
            required
          />
        </div>
        {tab === "signup" && (
          <div className="space-y-1">
            <Label
              htmlFor="wc-contact"
              className="block text-left text-sm font-semibold text-foreground"
            >
              Your email
            </Label>
            <Input
              id="wc-contact"
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="you@example.com"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              className={AUTH_INPUT}
              disabled={busy || disabled}
              required
            />
            <p className="text-left text-xs text-muted-foreground">
              For password resets and important account messages. You sign in with your username.
            </p>
          </div>
        )}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <Label htmlFor="wc-password" className="text-sm font-semibold text-foreground">
              Password
            </Label>
            {tab === "signin" && (
              <button
                type="button"
                onClick={() => setForgotOpen(true)}
                className="text-xs font-semibold text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                Forgot?
              </button>
            )}
          </div>
          <div className="relative">
            <Input
              id="wc-password"
              type={showPassword ? "text" : "password"}
              autoComplete={tab === "signin" ? "current-password" : "new-password"}
              placeholder={tab === "signin" ? "Your password" : "At least 6 characters"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={`${AUTH_INPUT} pr-11`}
              disabled={busy || disabled}
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted-foreground hover:text-foreground"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
        {tab === "signup" && (
          <div className="space-y-1">
            <Label
              htmlFor="wc-password-confirm"
              className="block text-left text-sm font-semibold text-foreground"
            >
              Confirm password
            </Label>
            <Input
              id="wc-password-confirm"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Type it again"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className={AUTH_INPUT}
              disabled={busy || disabled}
              required
            />
          </div>
        )}
        {tab === "signup" && (
          // The terms and the community rules are agreed to before anything is made or shared (Apple guideline
          // 1.2: users agree to terms with no tolerance for objectionable content; track-report.ts).
          <label className="flex cursor-pointer items-start gap-3 text-left text-xs text-muted-foreground">
            <input
              type="checkbox"
              required
              disabled={busy || disabled}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--primary)]"
            />
            <span>
              I agree to the{" "}
              <Link to="/terms" className="font-semibold text-foreground underline">
                Terms
              </Link>{" "}
              and{" "}
              <Link to="/policy" className="font-semibold text-foreground underline">
                Privacy policy
              </Link>
              . No hate, threats or harassment: tracks that break the rules are removed and the
              account can be closed.
            </span>
          </label>
        )}

        <Button
          type="submit"
          disabled={busy || disabled}
          className="h-12 w-full rounded-lg font-auth-body text-base font-black uppercase tracking-wider shadow-[0_12px_28px_-12px_hsl(var(--primary))]"
        >
          {busy ? (
            <>
              <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden />
              {tab === "signin" ? "Signing in…" : "Creating your account…"}
            </>
          ) : tab === "signin" ? (
            "Sign in"
          ) : (
            "Create account"
          )}
        </Button>
        <div aria-live="polite" className="sr-only">
          {busy ? "Signing you in" : ""}
        </div>
      </form>
      <ForgotPasswordDialog open={forgotOpen} onOpenChange={setForgotOpen} />
    </div>
  );
}

const OPEN_AUTH = "og:open-auth";
const OPEN_WIZARD = "og:open-guest-wizard";
const openAuth = () => window.dispatchEvent(new Event(OPEN_AUTH));
const openAuthFromBattle = () =>
  window.dispatchEvent(new CustomEvent(OPEN_AUTH, { detail: { fromBattle: true } }));
const openSongAuth = (title: string) =>
  window.dispatchEvent(new CustomEvent(OPEN_AUTH, { detail: { songTitle: title } }));
const openWizard = () => window.dispatchEvent(new Event(OPEN_WIZARD));
/** Guest made a track: sign up / in to keep it, then land in the library. */
const openSaveTrackAuth = (title: string) => {
  const url = new URL(window.location.href);
  url.searchParams.set("next", "/library");
  window.history.replaceState(null, "", url.toString());
  window.dispatchEvent(new CustomEvent(OPEN_AUTH, { detail: { savedTrack: title } }));
};
const OPEN_BATTLE = "og:open-guest-battle";
const openBattle = () => window.dispatchEvent(new Event(OPEN_BATTLE));
/** Earn page (referrals, daily drop) is for members: sign in, then land on /referrals. */
const openEarn = () => {
  const url = new URL(window.location.href);
  url.searchParams.set("next", "/referrals");
  window.history.replaceState(null, "", url.toString());
  openAuth();
};
/** Sports Guide is for members: sign in first, then land on /sports. */
const openSportsGuide = () => {
  const url = new URL(window.location.href);
  url.searchParams.set("next", "/sports");
  window.history.replaceState(null, "", url.toString());
  openAuth();
};

const openSignals = () => {
  const url = new URL(window.location.href);
  url.searchParams.set("next", "/signals");
  window.history.replaceState(null, "", url.toString());
  openAuth();
};

/** Signed-out song wizard: nothing generates until the visitor signs in. */
function GuestWizard() {
  const [open, setOpen] = useState(false);
  // Stays mounted after the first open so closing still animates.
  const [mounted, setMounted] = useState(false);
  // A character card (Di55 TRACKZ) opens the wizard with its story already written, ready to change.
  const [draft, setDraft] = useState<WizardDraft>();
  useEffect(() => {
    const on = (e: Event) => {
      setDraft((e as CustomEvent<{ draft?: WizardDraft }>).detail?.draft);
      setMounted(true);
      setOpen(true);
    };
    window.addEventListener(OPEN_WIZARD, on);
    return () => window.removeEventListener(OPEN_WIZARD, on);
  }, []);
  // Fetch the wizard in idle time so it opens instantly when tapped.
  useEffect(() => {
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const warm = () => void loadWizard().catch(() => {});
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(warm, { timeout: 5000 });
      return () => w.cancelIdleCallback?.(id);
    }
    const t = window.setTimeout(warm, 2500);
    return () => window.clearTimeout(t);
  }, []);
  // Website guests cook straight away (silent guest account + 99p); the phone
  // apps, or a backend with guest sign-ins off, fall back to signing up first.
  const guestCook = guestCreationAvailable();
  const done = async (result: WizardResult, draft: WizardDraft) => {
    if (guestCook && (await startGuestCreation(result))) return;
    try {
      localStorage.setItem(GUEST_PENDING_SONG_KEY, JSON.stringify({ result, draft }));
    } catch {
      /* storage blocked */
    }
    // Send them to the studio after sign-in (survives the Google round-trip).
    const url = new URL(window.location.href);
    url.searchParams.set("next", "/library");
    window.history.replaceState(null, "", url.toString());
    setTimeout(() => openSongAuth(result.title), 200);
  };
  if (!mounted) return null;
  return (
    <Suspense fallback={null}>
      <CreateNowWizard
        open={open}
        onOpenChange={setOpen}
        initialDraft={draft}
        onComplete={(result, draft) => void done(result, draft)}
        guestMode
        submitLabel={guestCook ? "Cook Master Track" : "Create my song"}
      />
    </Suspense>
  );
}

function AuthModal() {
  const { data: settings } = useSettings();
  const welcomeCoins = settings?.signup_credits ?? 20;
  const trackCoins = settings?.coins_per_full_unlock ?? 5;
  const freeTracks = trackCoins > 0 ? Math.floor(welcomeCoins / trackCoins) : 0;
  const [open, setOpen] = useState(false);
  const [songTitle, setSongTitle] = useState<string | null>(null);
  const [fromBattle, setFromBattle] = useState(false);
  const [savedTrack, setSavedTrack] = useState<string | null>(null);
  useEffect(() => {
    const on = (e: Event) => {
      const d = (
        e as CustomEvent<{ songTitle?: string; fromBattle?: boolean; savedTrack?: string }>
      ).detail;
      setSongTitle(d?.songTitle ?? null);
      setSavedTrack(d?.savedTrack ?? null);
      setFromBattle(!!d?.fromBattle);
      setOpen(true);
    };
    window.addEventListener(OPEN_AUTH, on);
    // Old #sign-in links still open the form.
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.('a[href="#sign-in"]');
      if (a) {
        e.preventDefault();
        setFromBattle(false);
        setSavedTrack(null);
        setOpen(true);
      }
    };
    document.addEventListener("click", onClick);
    // Arriving with "#sign-in" (old links from other pages): open the form straight away (2026-12-20).
    try {
      const u = new URL(window.location.href);
      if (u.hash === "#sign-in") {
        setOpen(true);
        u.hash = "";
        window.history.replaceState(window.history.state, "", u.pathname + u.search + u.hash);
      }
    } catch {
      // nothing to open
    }
    return () => {
      window.removeEventListener(OPEN_AUTH, on);
      document.removeEventListener("click", onClick);
    };
  }, []);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[92dvh] max-w-md overflow-y-auto bg-card p-5">
        <DialogTitle className="sr-only">Sign in or join OG Streamz</DialogTitle>
        <div id="sign-in">
          {songTitle && (
            <div className="mb-4 rounded-2xl border-2 border-primary bg-card p-4 text-card-foreground">
              <p className="font-display text-xl font-black">Your track is ready to cook 🎧</p>
              <p className="mt-1 text-sm">
                <span className="font-bold">"{songTitle}"</span> is saved. Join free, grab your{" "}
                {welcomeCoins} welcome O.G CA$H and cook it in one tap.
              </p>
              <ul className="mt-3 grid gap-1.5 text-sm font-semibold">
                <li>
                  🪙 {welcomeCoins} free welcome O.G CA$H
                  {freeTracks > 1 ? `, enough for ${freeTracks} tracks` : " to cook it"}
                </li>
                <li>👑 15 days of PRO — every style unlocked</li>
                <li>💸 Earn commission when friends join</li>
              </ul>
              <p className="mt-3 text-xs font-medium text-card-foreground/80">
                🔒 100% free. Email only for password resets — no spam, ever.
              </p>
            </div>
          )}
          {savedTrack && (
            <div className="mb-4 rounded-2xl border-2 border-amber-300/60 bg-card p-4 text-card-foreground">
              <p className="font-display text-xl font-black">Save your track forever 💾</p>
              <p className="mt-1 text-sm">
                <span className="font-bold">"{savedTrack}"</span> moves into your library as soon as
                you're in. New here? Join free below. Already an OG? Sign in.
              </p>
              <ul className="mt-3 grid gap-1.5 text-sm font-semibold">
                <li>🪙 Free welcome O.G CA$H</li>
                <li>👑 15 days of PRO on us</li>
              </ul>
            </div>
          )}
          {fromBattle && (
            <div className="mb-4 rounded-2xl border-2 border-primary bg-card p-4 text-card-foreground">
              <p className="font-display text-xl font-black">Don't stop now 🔥</p>
              <p className="mt-1 text-sm">Join free to keep battling — your chat comes with you.</p>
              <ul className="mt-3 grid gap-1.5 text-sm font-semibold">
                <li>🔒 Unlock Private chat — just you &amp; OG B0T, nobody else sees a word</li>
                <li>🪙 Earn O.G CA$H for every cuss you land</li>
                <li>👑 15 days of PRO on us</li>
              </ul>
            </div>
          )}
          <AuthButtons
            size="xl"
            initialTab={songTitle || savedTrack || fromBattle ? "signup" : "signin"}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}

function WelcomePage() {
  // Single session check for the whole page.
  useRedirectIfSignedIn();
  // A sub app (SUB-APPS, e.g. Diss Tracks) shows its own landing; sign-in and the guest track stay.
  const subApp = useSubApp();
  return (
    <AdminEditModeProvider>
      <main
        suppressHydrationWarning
        className="safe-top safe-bottom safe-x relative min-h-dvh overflow-x-hidden text-foreground"
      >
        {subApp ? (
          // Di55 TRACKZ (a "main shell" app) gets the rich, graphical landing that mirrors the main
          // site; the other sub apps keep their own plain landing.
          subApp.features.mainShell ? (
            <MusicLanding app={subApp} />
          ) : (
            <SubAppLanding app={subApp} />
          )
        ) : (
          <>
            <WelcomeBackdrop />
            <TopNav />
            <Hero />
            <Superpowers />
            <CommunityShowcase />
            <ClosingCta />
            <Footer />
          </>
        )}
        <AuthModal />
        <GuestWizard />
        <GuestStudio
          onSave={openSaveTrackAuth}
          onSignUpForCoins={(track) => {
            // After sign-up the library picks this song up and offers the pay
            // step, where the welcome coins cover it.
            if (track.result) {
              try {
                localStorage.setItem(
                  GUEST_PENDING_SONG_KEY,
                  JSON.stringify({ result: track.result, draft: {} }),
                );
              } catch {
                /* storage blocked */
              }
            }
            const url = new URL(window.location.href);
            url.searchParams.set("next", "/library");
            window.history.replaceState(null, "", url.toString());
            openSongAuth(track.title);
          }}
        />
        {subApp ? null : <BattleModal />}

        <div className="fixed bottom-4 right-4 z-50">
          <AdminEditModeToggle />
        </div>
      </main>
    </AdminEditModeProvider>
  );
}

function CardEditBadge() {
  const { enabled } = useAdminEditMode();
  const { isAdmin } = useRole();
  if (!enabled || !isAdmin) return null;
  return (
    <div
      className="pointer-events-none absolute left-3 top-3 z-20 grid h-7 w-7 place-items-center rounded-full bg-primary text-primary-foreground shadow-glow ring-2 ring-background"
      title="This card is editable — click any text to edit"
    >
      <Pencil className="h-3.5 w-3.5" />
    </div>
  );
}

function TopNav() {
  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-background/40 backdrop-blur-xl">
      <nav
        aria-label="Primary"
        className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:h-20 sm:px-8"
      >
        <Link
          to="/welcome"
          aria-label="OG Streamz — home"
          className="group flex min-w-0 items-center gap-3"
        >
          <img
            src={ogStreamzLogo}
            alt=""
            aria-hidden
            className="h-12 w-12 shrink-0 rounded-2xl object-cover shadow-glow ring-1 ring-white/15 sm:h-14 sm:w-14"
          />
          <div className="min-w-0 leading-none">
            <p className="font-display truncate text-lg font-black uppercase tracking-tight sm:text-xl">
              OG Streamz
            </p>
            <p className="mt-1 hidden items-center gap-1.5 sm:inline-flex text-[0.7rem] font-semibold uppercase tracking-[0.22em] text-foreground/85 sm:text-xs">
              <span>Powered by</span>
              <OgBotLogo className="h-6 w-6 sm:h-7 sm:w-7" />
              <span>OG B0T</span>
            </p>
          </div>
        </Link>
        <div className="flex items-center gap-2">
          <BackgroundMusicHeaderControl />
          <Button size="sm" className="h-10 rounded-xl font-black uppercase" onClick={openAuth}>
            Sign in / Join
          </Button>
        </div>
      </nav>
    </header>
  );
}

/** The original OG Bot logo, centred at the top and fading into the page. */
function MasterLogo() {
  return (
    <div className="relative mx-auto w-full max-w-[13.5rem] sm:max-w-[15rem] lg:max-w-[16rem]">
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-[12%] inset-y-[18%] rounded-full bg-glow-primary blur-2xl"
      />
      <DodgyLogo
        src={masterLogo}
        alt="OG B0T logo: the red TV-headed mascot in sunglasses with blue flames"
        size={512}
        aspectRatio="1607 / 1275"
        glow={false}
        priority
        className="relative w-full"
        imageClassName="[mask-image:radial-gradient(ellipse_at_center,black_42%,transparent_72%)]"
      />
      {/* A slow light sweep across the logo (off with reduced motion). */}
      <span
        aria-hidden
        className="og-logo-sweep pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_65%)]"
      />
    </div>
  );
}

/** The two main actions, used in the hero and again at the bottom of the page. */
function PrimaryActions({ className = "" }: { className?: string }) {
  const native = useIsNativeApp();
  return (
    <div className={`mx-auto grid w-full max-w-xl gap-3 sm:grid-cols-2 ${className}`}>
      <Button
        size="lg"
        variant="destructive"
        onClick={openBattle}
        className="h-14 rounded-2xl text-base font-black uppercase tracking-wide shadow-glow"
      >
        {native ? APP_CUSS_CARD.title : "Enter 0G F0RUM"}
      </Button>
      <Button
        size="lg"
        onClick={openWizard}
        className="h-14 rounded-2xl text-base font-black uppercase tracking-wide shadow-glow"
      >
        Create a Track
      </Button>
    </div>
  );
}

/** 0G F0RUM opens as its own popup so the page stays clean. */
function BattleModal() {
  const age = useAge();
  const waiting = useRef(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    // On the website, someone we haven't asked yet gets "18 or over?" first (age-mode.ts).
    const on = () => {
      if (age.band || age.phone) return setOpen(true);
      waiting.current = true;
      askAge();
    };
    const asked = () => {
      if (waiting.current) setOpen(true);
      waiting.current = false;
    };
    window.addEventListener(OPEN_BATTLE, on);
    window.addEventListener(AGE_CLOSED, asked);
    return () => {
      window.removeEventListener(OPEN_BATTLE, on);
      window.removeEventListener(AGE_CLOSED, asked);
    };
  }, [age.band, age.phone]);
  return (
    <>
      <AgeDialog />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          // The room is the whole screen, the same as members get.
          className={
            age.savage
              ? "safe-top safe-bottom flex h-dvh max-h-dvh w-screen max-w-none flex-col overflow-hidden border-0 bg-background p-0 shadow-none sm:rounded-none"
              : "flex max-h-[94dvh] w-[calc(100vw-1rem)] max-w-xl flex-col overflow-hidden border-0 bg-transparent p-0 shadow-none"
          }
        >
          <DialogTitle className="sr-only">
            {age.phone ? "Cuss OG B0T" : "0G F0RUM — cuss OG B0T"}
          </DialogTitle>
          {age.savage ? (
            <GuestBattle
              onNeedAccount={() => {
                setOpen(false);
                setTimeout(openAuthFromBattle, 150);
              }}
            />
          ) : (
            <div className="space-y-3 rounded-2xl border border-border bg-card p-6 text-center">
              <h2 className="font-display text-xl font-black">Cuss OG B0T one to one</h2>
              <p className="text-sm text-muted-foreground">
                {age.band === "child"
                  ? "OG B0T is for people aged 13 and over."
                  : "Sign in and trade insults with OG B0T in your own private chat."}
              </p>
              {age.band !== "child" && (
                <Button
                  className="min-h-11 w-full"
                  onClick={() => {
                    setOpen(false);
                    setTimeout(openAuthFromBattle, 150);
                  }}
                >
                  Sign in to cuss OG B0T
                </Button>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function Hero() {
  const signalsPortal = useSignalsPortal();
  const carrom = useCarromLink({ guest: true });
  const native = useIsNativeApp();
  return (
    <section
      className={`relative mx-auto max-w-5xl px-3 pt-3 pb-8 sm:px-8 sm:pt-6 sm:pb-14 ${native ? "" : "og-danger"}`}
    >
      {!native && <DangerGlow />}
      <MasterLogo />
      {!native && <DangerStamp />}
      <div className="relative mx-auto -mt-2 w-full max-w-3xl text-center sm:mt-0 md:max-w-5xl">
        <h1 className="font-display text-[clamp(1.8rem,8vw,2.6rem)] font-black leading-[0.95] tracking-[-0.035em] [text-wrap:balance] md:text-[clamp(2.4rem,4.6vw,3.4rem)]">
          <span className="wc-pop block md:inline">CUSS THE BOT. </span>
          <span className="wc-pop block md:inline" style={{ animationDelay: "0.12s" }}>
            DROP THE{" "}
            <span className="wc-bounce-soft inline-block italic text-accent">DISS.</span>{" "}
          </span>
          <span className="wc-pop block md:block" style={{ animationDelay: "0.24s" }}>
            OR COOK A HIT.
          </span>
        </h1>

        <p className="mx-auto mt-3 max-w-xl text-sm font-medium text-foreground/85 sm:mt-4 sm:text-lg md:max-w-2xl">
          {native
            ? "Step into the world of OG B0T. Trade cusses, create your sound and share it."
            : "You weren't meant to find this channel. He's savage, he's petty and he bites back. Trade cusses live or drop a diss track. Leave your ego at the door."}
        </p>
      </div>

      {!native && <DangerDoor onEnter={openBattle} onTrack={openWizard} />}

      <div id="modes" className="mx-auto mt-5 max-w-4xl scroll-mt-24 sm:mt-7">
        <h2 className="text-center text-xs font-black uppercase tracking-[0.3em] text-foreground/80 sm:text-sm">
          Choose your mode
        </h2>
        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:mt-5 sm:gap-6">
          <ModeCard
            tone="crimson"
            className="og-rise"
            {...(native
              ? APP_CUSS_CARD
              : {
                  image: modeArt.battleZone,
                  imageAlt: "0G F0RUM badge",
                  eyebrow: "Live now",
                  live: true,
                  title: "0G F0RUM",
                  description: "Cuss OG B0T. Bank O.G CA$H for every hit.",
                  cta: "Enter 0G F0RUM",
                })}
            onClick={openBattle}
          />
          <ModeCard
            tone="blue"
            className="og-rise"
            style={{ animationDelay: "0.1s" }}
            image={modeArt.createTrack}
            imageAlt="OG B0T Create a Track badge"
            eyebrow="AI studio"
            title="Make a Track"
            description="Get OG B0T to create a diss track or song"
            cta="Create a Track"
            onClick={openWizard}
          />
          <ModeCard
            tone="silver"
            className="og-rise"
            style={{ animationDelay: "0.2s" }}
            image={modeArt.sportsGuide}
            imageAlt="OG B0T Sports Guide badge"
            eyebrow="Members only"
            title="Sports Guide"
            description="Daily fixtures, fight cards and TV listings."
            cta="Open Sports Guide"
            onClick={openSportsGuide}
          />
          {signalsPortal.enabled && (
            <ModeCard
              tone="emerald"
              className="og-rise"
              style={{ animationDelay: "0.3s" }}
              image={modeArt.signals}
              imageAlt="OG Signals badge"
              eyebrow="Members only"
              title="OG Signals"
              description="Gold, forex and Bitcoin signals, live."
              cta="Open Signals"
              onClick={openSignals}
            />
          )}
          <ModeCard
            onShown={carrom.onShown}
            tone="gold"
            className="og-rise"
            style={{ animationDelay: signalsPortal.enabled ? "0.4s" : "0.3s" }}
            image={modeArt.carrom}
            imageAlt="OG Carrom badge"
            eyebrow="New game"
            title="OG Carrom"
            description="Strike. Pocket. Win. Online, vs the computer or with mates."
            cta="Play OG Carrom"
            onClick={() => void carrom.open()}
          />
          <PrintingCard delay={signalsPortal.enabled ? 0.5 : 0.4} />
          <FamilyAppCards delay={signalsPortal.enabled ? 0.5 : 0.4} />
          {/* Teaser: OG KEYS, the coming password and API key vault. */}
          <ModeCard
            tone="silver"
            className="og-rise"
            style={{ animationDelay: signalsPortal.enabled ? "0.7s" : "0.6s" }}
            image={modeArt.ogKeys}
            imageAlt="OG KEYS coming soon badge"
            eyebrow="Coming soon"
            title="OG Keys"
            description="Passwords and API keys, locked in one vault."
            cta="Coming soon"
            onClick={() => toast("OG KEYS is coming soon. Your own vault for passwords and keys.")}
          />
        </div>
      </div>
    </section>
  );
}

const PERSONAL_BANNER_KEY = "welcome.personal_banner.dismissed";

function Superpowers() {
  return (
    <OgPowers
      onBattle={openBattle}
      onCreate={openWizard}
      onEarn={openEarn}
      editBadge={<CardEditBadge />}
    />
  );
}

function ClosingCta() {
  return (
    <section id="how" className="relative border-t border-border/40">
      <div className="relative mx-auto max-w-3xl px-4 py-12 sm:px-8 sm:py-16">
        <div className="relative overflow-hidden rounded-3xl border border-white/12 bg-card/90 px-5 py-8 text-center shadow-card backdrop-blur-xl sm:px-10 sm:py-12">
          <CardEditBadge />
          <EditableContent
            as="p"
            contentKey="welcome.closing.eyebrow"
            defaultValue="Ready?"
            className="block text-xs font-black uppercase tracking-[0.3em] text-foreground/75 sm:text-sm"
          />
          <EditableContent
            as="h2"
            contentKey="welcome.closing.title"
            defaultValue="Your next prompt could be a hit."
            multiline
            className="font-display mt-3 block text-balance text-4xl font-black leading-[0.95] tracking-[-0.04em] sm:text-6xl"
          />
          <p className="mx-auto mt-4 max-w-md text-sm text-foreground/85 sm:text-lg">
            Free account in seconds. 15 days of PRO on us, no card needed.
          </p>
          <PrimaryActions className="mt-7" />
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-white/10">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-2 px-5 py-8 text-center text-sm text-foreground/80 sm:flex-row sm:justify-between sm:px-8 sm:text-left">
        <nav
          aria-label="Footer"
          className="flex flex-wrap items-center justify-center gap-x-1 sm:order-2"
        >
          <Link
            to="/policy"
            className="inline-flex min-h-11 items-center rounded-md px-3 transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Privacy
          </Link>
          <Link
            to="/terms"
            className="inline-flex min-h-11 items-center rounded-md px-3 transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Terms
          </Link>
          <Link
            to="/trust"
            className="inline-flex min-h-11 items-center rounded-md px-3 transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Trust
          </Link>
          <Link
            to="/styles/rap"
            className="inline-flex min-h-11 items-center rounded-md px-3 transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            AI rap generator
          </Link>
          {/* Opens the sign-in form on this page (a link to /auth only bounced back here, found 2026-12-20). */}
          <a
            href="#sign-in"
            className="inline-flex min-h-11 items-center rounded-md px-3 transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Sign in
          </a>
        </nav>
        <p className="inline-flex items-center gap-2 sm:order-1">
          <OgBotLogo className="h-5 w-5" />© {new Date().getFullYear()} OG Studio · Powered by OG
          Bot
        </p>
      </div>
    </footer>
  );
}
