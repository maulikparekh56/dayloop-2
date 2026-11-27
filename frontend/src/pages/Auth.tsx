import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { errorMessage } from "@/lib/teams";

export default function Auth({ initialMode }: { initialMode: "login" | "signup" }) {
  const { user, login, signup, sessionExpired } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [mode, setMode] = useState<"login" | "signup">(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const next = params.get("next") || "/";

  if (user) return <Navigate to={next} replace />;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (mode === "signup") await signup(email.trim(), password, name.trim());
      else await login(email.trim(), password);
      navigate(next, { replace: true });
    } catch (failure) {
      setError(errorMessage(failure));
      setBusy(false);
    }
  };

  const signupMode = mode === "signup";
  return <div data-testid="auth-view" className="page-wrap max-w-md">
    <div><p className="eyebrow">{signupMode ? "Create your account" : "Welcome back"}</p><h1 data-testid="auth-title" className="page-title">{signupMode ? "Sign up" : "Sign in"}</h1><p className="page-subtitle">{signupMode ? "Your planner syncs across your devices and you can join or create teams. Your personal planner stays private." : "Sign in to sync your planner and open your teams."}</p></div>
    {sessionExpired && <p data-testid="auth-session-expired" className="rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">Your session ended. Please sign in again. Your planner on this device is safe.</p>}
    <form onSubmit={submit} className="settings-section space-y-4" noValidate>
      {signupMode && <div><label htmlFor="auth-name" className="field-label">Your name</label><input id="auth-name" data-testid="auth-name-input" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} maxLength={60} required className="field-input" /><p className="mt-1 text-xs text-muted-foreground">Teammates see this name, never your email.</p></div>}
      <div><label htmlFor="auth-email" className="field-label">Email</label><input id="auth-email" data-testid="auth-email-input" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required className="field-input" /></div>
      <div><label htmlFor="auth-password" className="field-label">Password</label><input id="auth-password" data-testid="auth-password-input" type="password" autoComplete={signupMode ? "new-password" : "current-password"} value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} required className="field-input" />{signupMode && <p className="mt-1 text-xs text-muted-foreground">At least 8 characters.</p>}</div>
      {error && <p data-testid="auth-error" role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
      <Button data-testid="auth-submit-button" type="submit" disabled={busy || !email || !password || (signupMode && !name.trim())} className="h-10 w-full">{busy ? "Please wait…" : signupMode ? "Create account" : "Sign in"}</Button>
      <p className="text-center text-sm text-muted-foreground">{signupMode ? "Already have an account?" : "New here?"} <button type="button" data-testid="auth-switch-button" onClick={() => { setMode(signupMode ? "login" : "signup"); setError(""); }} className="font-medium text-primary underline-offset-4 hover:underline">{signupMode ? "Sign in" : "Create an account"}</button></p>
    </form>
    <p className="text-center text-sm"><Link data-testid="auth-guest-link" to="/" className="text-muted-foreground underline-offset-4 hover:underline">Continue without an account</Link><span className="block mt-1 text-xs text-muted-foreground">Your planner stays on this device only. You can add an account later.</span></p>
  </div>;
}
