"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { CURRENT_POLICY_VERSIONS } from "@/content/policy-versions";

type RegistrationReadiness = {
  status: "ready" | "not_ready";
  checks: { database: boolean; redis: boolean; authConfiguration: boolean; verificationEmail: boolean };
  missingConfiguration: string[];
};

export function AuthForm({ mode, twoFactor = false }: { mode: "sign-in" | "sign-up"; twoFactor?: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState<"form" | "verify" | "email-code">(twoFactor ? "verify" : "form");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [termsContent, setTermsContent] = useState("");
  const [termsRead, setTermsRead] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [readiness, setReadiness] = useState<RegistrationReadiness | null>(null);

  const isSignUp = mode === "sign-up";

  useEffect(() => {
    if (!isSignUp) return;
    let active = true;
    void fetch("/api/v1/health/ready", { cache: "no-store" }).then(async (response) => {
      const body = await response.json() as RegistrationReadiness;
      if (active) setReadiness(body);
    }).catch(() => {
      if (active) setReadiness({ status: "not_ready", checks: { database: false, redis: false, authConfiguration: false, verificationEmail: false }, missingConfiguration: [] });
    });
    return () => { active = false; };
  }, [isSignUp]);

  useEffect(() => {
    if (!isSignUp) return;
    let active = true;
    void fetch("/api/v1/policies", { cache: "no-store" }).then((response) => response.json()).then((body) => {
      const current = (body.data as Array<{ type: string; version: string; content: string }>).find((item) => item.type === "TERMS" && item.version === CURRENT_POLICY_VERSIONS.TERMS);
      if (active && current) setTermsContent(current.content);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [isSignUp]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    if (isSignUp && password !== confirmPassword) { setMessage("Passwords do not match."); return; }
    if (isSignUp && (!termsRead || !accepted)) { setMessage("Read the Terms to the end and accept the current Terms, Privacy Notice, and Cookie Notice to register."); return; }
    setBusy(true);
    try {
      if (isSignUp) {
        const result = await authClient.signUp.email({
          email: email.trim().toLowerCase(),
          password,
          name: name.trim(),
          username: username.trim(),
          termsAcceptedVersion: CURRENT_POLICY_VERSIONS.TERMS,
          privacyAcceptedVersion: CURRENT_POLICY_VERSIONS.PRIVACY,
          cookieAcceptedVersion: CURRENT_POLICY_VERSIONS.COOKIE
        });
        if (result.error) {
          if ((result.error.status ?? 0) >= 500) throw new Error("Registration could not finish because an account service is unavailable. Check service readiness below; if a verification email arrived, verify that account instead of registering again.");
          throw new Error(result.error.message ?? "Could not create your account.");
        }
        setStep("verify");
        setMessage("If the address can receive mail, a six-digit verification code is on its way.");
      } else {
        const result = await authClient.signIn.email({ email: email.trim().toLowerCase(), password });
        if (result.error) {
          if (result.error.status === 428) { setMessage("For security, use email-code sign-in or wait before trying a password again."); return; }
          throw new Error(result.error.message ?? "Sign in failed.");
        }
        if ((result.data as typeof result.data & { twoFactorRedirect?: boolean } | undefined)?.twoFactorRedirect) {
          setStep("verify");
          setMessage("Enter the authenticator code to complete sign in.");
        } else {
          router.push("/dashboard");
          router.refresh();
        }
      }
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "The request failed. Try again.");
    } finally { setBusy(false); }
  }

  async function verify(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setBusy(true);
    try {
      if (isSignUp) {
        const result = await authClient.emailOtp.verifyEmail({ email: email.trim().toLowerCase(), otp: otp.trim() });
        if (result.error) throw new Error(result.error.message ?? "The code is invalid or expired.");
        setMessage("Email verified. Sign in to continue.");
        router.push("/sign-in?verified=1");
      } else {
        const result = await authClient.twoFactor.verifyTotp({ code: otp.trim() });
        if (result.error) throw new Error(result.error.message ?? "The authenticator code is invalid.");
        router.push("/dashboard");
        router.refresh();
      }
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Code verification failed.");
    } finally { setBusy(false); }
  }

  async function requestSignInCode() {
    setBusy(true); setMessage("");
    try {
      const result = await authClient.emailOtp.sendVerificationOtp({ email: email.trim().toLowerCase(), type: "sign-in" });
      if (result.error) throw new Error(result.error.message ?? "If the account can receive mail, a code will be sent.");
      setStep("email-code"); setMessage("If the account can receive mail, a sign-in code is on its way.");
    } catch (cause) { setStep("email-code"); setMessage(cause instanceof Error ? cause.message : "If the account can receive mail, a code will be sent."); }
    finally { setBusy(false); }
  }

  async function verifySignInCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      const result = await authClient.signIn.emailOtp({ email: email.trim().toLowerCase(), otp: otp.trim() });
      if (result.error) throw new Error(result.error.message ?? "The code is invalid or expired.");
      router.push("/dashboard"); router.refresh();
    } catch (cause) { setMessage(cause instanceof Error ? cause.message : "Code verification failed."); }
    finally { setBusy(false); }
  }

  async function resendCode() {
    setBusy(true);
    setMessage("");
    try {
      const result = await authClient.emailOtp.sendVerificationOtp({ email: email.trim().toLowerCase(), type: "email-verification" });
      if (result.error) throw new Error(result.error.message ?? "Could not send a code.");
      setMessage("If the address can receive mail, a new code is on its way.");
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Could not send a code.");
    } finally { setBusy(false); }
  }

  return <section className="panel form-card">
    <div className="brand" style={{ marginBottom: 22 }}><span className="brand-mark">R</span><span className="brand-copy">RO SCOUT<small>OPPORTUNITY INTELLIGENCE</small></span></div>
    <h1>{step === "verify" ? (isSignUp ? "Verify your email" : "Authenticator check") : step === "email-code" ? "Sign in with email code" : isSignUp ? "Create your account" : "Welcome back"}</h1>
    <p>{step === "verify" ? isSignUp ? `Enter the six-digit code sent to ${email}.` : "Enter the six-digit code from your authenticator app." : step === "email-code" ? `Enter the six-digit code sent to ${email}.` : isSignUp ? "Set up a secure RoScout research account." : "Sign in to your RoScout workspace."}</p>
    {isSignUp && readiness?.status === "not_ready" && <div className="notice" role="alert" style={{ margin: "12px 0" }}><strong>Account creation is not ready on this server.</strong><p style={{ margin: "7px 0 0" }}>It needs a working database and Redis, secure auth secrets, and a real verification-email sender. {readiness.missingConfiguration.length ? `Missing configuration: ${readiness.missingConfiguration.join(", ")}.` : "Some services are offline or not configured."} Check <a href="/api/v1/health/ready" target="_blank" rel="noreferrer" style={{ color: "#f0d28d" }}>service readiness</a> or ask the site operator to configure it.</p></div>}
    {step === "form" ? <form className="stack" onSubmit={submit}>
      {isSignUp && <label className="field">Display name<input className="control" autoComplete="name" required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} /></label>}
      {isSignUp && <label className="field">Username<input className="control" autoComplete="username" required minLength={3} maxLength={30} pattern="[A-Za-z0-9_.]+" value={username} onChange={(event) => setUsername(event.target.value)} /></label>}
      <label className="field">Email<input className="control" type="email" autoComplete="email" required maxLength={320} value={email} onChange={(event) => setEmail(event.target.value)} /></label>
      <label className="field">Password<input className="control" type="password" autoComplete={isSignUp ? "new-password" : "current-password"} required minLength={12} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} /></label>
      {isSignUp && <label className="field">Confirm password<input className="control" type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} /></label>}
      {isSignUp && <><div className="panel panel-pad"><strong>Terms of Service · {CURRENT_POLICY_VERSIONS.TERMS}</strong><div className="policy-content" onScroll={(event) => { const element = event.currentTarget; if (element.scrollTop + element.clientHeight >= element.scrollHeight - 4) setTermsRead(true); }} style={{ maxHeight: 190, overflowY: "auto", whiteSpace: "pre-wrap", marginTop: 10 }}>{termsContent || "Loading the current Terms…"}</div><small className="muted">{termsRead ? "Terms read to the end." : "Scroll through the Terms to the end before you accept."}</small></div><label className="checkbox-row"><input type="checkbox" checked={accepted} disabled={!termsRead} onChange={(event) => setAccepted(event.target.checked)} /><span>I have read and accept the <Link href="/policies/terms" target="_blank">Terms</Link>, <Link href="/policies/privacy" target="_blank">Privacy Notice</Link>, and <Link href="/policies/cookies" target="_blank">Cookie Notice</Link>. These documents are drafts pending operator/legal review.</span></label></>}
      <button className="button button-primary" disabled={busy}>{busy ? "Working…" : isSignUp ? "Create account" : "Sign in"}</button>
      {!isSignUp && <Link href="/forgot-password" style={{ color: "#a9b8ff", fontSize: 12 }}>Forgot your password?</Link>}
      {!isSignUp && <button type="button" className="button" disabled={busy || !email} onClick={() => void requestSignInCode()}>Use a six-digit email code</button>}
    </form> : step === "verify" ? <form className="stack" onSubmit={verify}>
      {isSignUp && <label className="field">Six-digit email code<input className="control" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} required value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))} /></label>}
      {!isSignUp && <label className="field">Authenticator code<input className="control" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} required value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))} /></label>}
      <button className="button button-primary" disabled={busy}>{busy ? "Verifying…" : "Verify"}</button>
      {isSignUp && <button type="button" className="button" disabled={busy} onClick={() => void resendCode()}>Send another code</button>}
      <button type="button" className="button button-quiet" onClick={() => { setStep("form"); setOtp(""); setMessage(""); }}>Back</button>
    </form> : <form className="stack" onSubmit={verifySignInCode}>
      <label className="field">Six-digit sign-in code<input className="control" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} required value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))} /></label>
      <button className="button button-primary" disabled={busy}>{busy ? "Verifying…" : "Sign in with code"}</button>
      <button type="button" className="button" disabled={busy} onClick={() => void requestSignInCode()}>Resend code</button>
      <button type="button" className="button button-quiet" onClick={() => { setStep("form"); setOtp(""); setMessage(""); }}>Back</button>
    </form>}
    <p className={`form-message ${message.includes("verified") || message.includes("on its way") ? "success-text" : message ? "error-text" : ""}`} role="status">{message}</p>
    {step === "form" && <div className="muted" style={{ marginTop: 10, fontSize: 12 }}>{isSignUp ? <>Already registered? <Link href="/sign-in" style={{ color: "#a9b8ff" }}>Sign in</Link></> : <>New to RoScout? <Link href="/sign-up" style={{ color: "#a9b8ff" }}>Create an account</Link></>}</div>}
  </section>;
}

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function requestCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      const result = await authClient.emailOtp.requestPasswordReset({ email: email.trim().toLowerCase() });
      if (result.error) throw new Error(result.error.message ?? "If an account exists, a reset code can be sent.");
      setSent(true); setMessage("If the address is registered, a reset code is on its way.");
    } catch { setSent(true); setMessage("If the address is registered, a reset code is on its way."); }
    finally { setBusy(false); }
  }
  async function reset(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      const result = await authClient.emailOtp.resetPassword({ email: email.trim().toLowerCase(), otp: otp.trim(), password });
      if (result.error) throw new Error(result.error.message ?? "The code is invalid or expired.");
      setMessage("Password updated. You can now sign in.");
    } catch (cause) { setMessage(cause instanceof Error ? cause.message : "Password reset failed."); }
    finally { setBusy(false); }
  }
  return <section className="panel form-card"><div className="brand" style={{ marginBottom: 22 }}><span className="brand-mark">R</span><span className="brand-copy">RO SCOUT<small>OPPORTUNITY INTELLIGENCE</small></span></div><h1>Reset your password</h1><p>We’ll send a one-time reset code if the address is registered.</p>{!sent ? <form className="stack" onSubmit={requestCode}><label className="field">Email<input className="control" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label><button className="button button-primary" disabled={busy}>{busy ? "Sending…" : "Send reset code"}</button></form> : <form className="stack" onSubmit={reset}><label className="field">Six-digit reset code<input className="control" inputMode="numeric" pattern="[0-9]{6}" minLength={6} maxLength={6} required value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))} /></label><label className="field">New password<input className="control" type="password" minLength={12} maxLength={128} required value={password} onChange={(event) => setPassword(event.target.value)} /></label><button className="button button-primary" disabled={busy}>{busy ? "Updating…" : "Update password"}</button></form>}<p className="form-message" role="status">{message}</p><Link href="/sign-in" style={{ color: "#a9b8ff", fontSize: 12 }}>Back to sign in</Link></section>;
}
