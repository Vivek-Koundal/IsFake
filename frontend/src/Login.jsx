import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  LoaderCircle,
  Volume2,
  VolumeX,
} from "lucide-react";
import { GoogleAuthProvider, signInWithPopup } from "firebase/auth";
import { auth, firebaseConfigured } from "./firebase";

export default function Login() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [mediaError, setMediaError] = useState("");
  const videoRef = useRef(null);
  const audioRef = useRef(null);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    function handlePreferenceChange(event) {
      setReducedMotion(event.matches);
      if (event.matches) {
        videoRef.current?.pause();
        audioRef.current?.pause();
        setSoundEnabled(false);
      } else {
        videoRef.current?.play().catch(() => {
          setMediaError("The background video could not start; sign-in is still available.");
        });
      }
    }

    preference.addEventListener("change", handlePreferenceChange);
    return () => preference.removeEventListener("change", handlePreferenceChange);
  }, []);

  async function signIn() {
    setError("");
    if (!firebaseConfigured || !auth) {
      setError("Firebase is not configured. Add its web app settings to frontend/.env.local and restart Vite.");
      return;
    }

    setBusy(true);
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (authError) {
      const messages = {
        "auth/operation-not-allowed": "Enable Google sign-in in Firebase Authentication settings.",
        "auth/popup-blocked": "Allow popups for this site and try again.",
        "auth/popup-closed-by-user": "The Google sign-in window was closed before finishing.",
        "auth/cancelled-popup-request": "A sign-in window is already open.",
        "auth/network-request-failed": "Firebase could not be reached. Check your connection and Firebase settings.",
      };
      const message = authError.code === "auth/unauthorized-domain"
        ? `Add ${window.location.hostname} to Firebase Authentication's authorized domains.`
        : messages[authError.code] || "Google sign-in failed. Check your Firebase settings and try again.";
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleSound() {
    const audio = audioRef.current;
    if (!audio) return;
    setMediaError("");
    if (soundEnabled) {
      audio.pause();
      setSoundEnabled(false);
      return;
    }

    audio.currentTime = videoRef.current?.currentTime || 0;
    try {
      await audio.play();
      setSoundEnabled(true);
    } catch {
      setMediaError("Sound could not start. Press Enable sound again or check your browser settings.");
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-ink px-4 py-10 pb-20 sm:px-6 sm:pb-24">
      <div aria-hidden="true" className="pointer-events-none absolute -left-40 -top-40 h-[420px] w-[420px] rounded-full bg-amber-400/[.055] blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-48 -right-36 h-[500px] w-[500px] rounded-full bg-sky-400/[.045] blur-3xl" />
      <video
        ref={videoRef}
        aria-hidden="true"
        tabIndex={-1}
        autoPlay={!reducedMotion}
        muted
        loop
        playsInline
        preload="metadata"
        className="login-background-video pointer-events-none absolute inset-0 h-full w-full object-cover"
      >
        <source src="/login-background.mp4" type="video/mp4" />
      </video>
      <audio
        ref={audioRef}
        aria-hidden="true"
        loop
        preload="metadata"
      >
        <source src="/login-background.mp4" type="audio/mp4" />
      </audio>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-slate-950/25" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-br from-slate-950/30 via-slate-950/15 to-slate-950/35" />
      <div className="relative z-10 w-full max-w-md overflow-hidden rounded-3xl border border-slate-300/25 bg-slate-950/[.04] shadow-[0_30px_120px_rgba(0,0,0,.55)] backdrop-blur-sm">
        <section className="flex min-h-[320px] flex-col items-center justify-center bg-transparent p-6 text-center sm:p-8">
          <div className="mb-7 max-w-sm">
            <h2 className="text-2xl font-semibold tracking-tight text-white">Sign in to IsFake</h2>
            <p className="mt-2 text-sm leading-6 text-slate-400">Continue securely with your Google account.</p>
          </div>

          {!firebaseConfigured && (
            <div role="alert" className="mb-5 flex max-w-sm gap-2 rounded-xl border border-amber-400/25 bg-amber-400/[.06] p-3 text-left text-xs leading-5 text-amber-100">
              <AlertCircle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
              Firebase configuration is missing. Add the VITE_FIREBASE_* settings to frontend/.env.local, then restart Vite.
            </div>
          )}

          {error && (
            <div role="alert" className="mb-5 flex max-w-sm gap-2 rounded-xl border border-orange-400/25 bg-orange-400/[.07] p-3 text-left text-xs leading-5 text-orange-100">
              <AlertCircle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />{error}
            </div>
          )}

          <button
            type="button"
            onClick={signIn}
            disabled={busy || !firebaseConfigured}
            className="inline-flex min-h-12 w-full max-w-sm items-center justify-center gap-3 rounded-xl bg-white px-5 text-sm font-semibold text-slate-800 shadow-lg transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? (
              <LoaderCircle size={18} className="animate-spin" aria-hidden="true" />
            ) : (
              <span aria-hidden="true" className="text-lg font-bold text-[#4285F4]">G</span>
            )}
            {busy ? "Connecting to Google…" : "Continue with Google"}
            {!busy && <ArrowRight size={16} aria-hidden="true" className="text-slate-500" />}
          </button>

          <p className="mt-5 max-w-sm text-[11px] leading-5 text-slate-500">
            You’ll be redirected to Google to choose an account. IsFake does not see or store your Google password.
          </p>
        </section>
      </div>
      <div className="absolute bottom-4 right-4 z-20 flex items-center gap-2">
        <button
          type="button"
          onClick={toggleSound}
          aria-label={soundEnabled ? "Mute background sound" : "Enable background sound"}
          title={soundEnabled ? "Mute background sound" : "Enable background sound"}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-600/80 bg-slate-950/75 px-3 text-xs font-medium text-slate-200 shadow-lg backdrop-blur transition hover:border-slate-400 hover:bg-slate-900 focus-visible:outline-sky-400"
        >
          {soundEnabled ? <Volume2 size={15} aria-hidden="true" /> : <VolumeX size={15} aria-hidden="true" />}
          <span className="hidden sm:inline">{soundEnabled ? "Mute sound" : "Enable sound"}</span>
        </button>
      </div>
      {mediaError && (
        <p role="status" className="absolute bottom-[4.25rem] right-4 z-20 max-w-xs rounded-lg border border-amber-400/25 bg-slate-950/90 px-3 py-2 text-right text-xs text-amber-100 shadow-lg">
          {mediaError}
        </p>
      )}
    </main>
  );
}
