import { useEffect, useState } from "react";
import StatusBar from "./StatusBar.jsx";
import { login } from "../api/auth.js";
import "./Login.css";

export default function Login({ notice = "", onLogin, onVisitor, onLive }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [help, setHelp] = useState(null);

  useEffect(() => {
    if (!help) return;
    const onKey = (e) => e.key === "Escape" && setHelp(null);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [help]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    if (!username.trim()) return setError("Please enter your username.");
    if (!password) return setError("Please enter your password.");
    setError("");
    setLoading(true);
    try {
      const session = await login(username, password);
      onLogin?.(session);
    } catch (err) {
      setError(err?.message || "Login failed. Please try again.");
      setPassword("");
      setLoading(false);
    }
  };

  return (
    <main className="login">
      <StatusBar />

      <div className="login-inner">
        <div className="login-brand">
          <img className="login-logo" src="/logo.png" alt="Sigma logo" />
        </div>

        <header className="login-head">
          <h1 className="login-title">
            <span className="welcome">Welcome</span>{" "}
            <span className="back">Back!</span>
          </h1>
          <p className="login-subtitle">Sign in to your account</p>
        </header>

        <form className="login-form" onSubmit={handleSubmit}>
          <label className="field">
            <span className="field-label">Username</span>
            <input
              type="text"
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={10}
              placeholder="Enter your username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={loading}
              required
            />
          </label>

          <label className="field">
            <span className="field-label">Password</span>
            <span className="pw-wrap">
              <input
                type={showPw ? "text" : "password"}
                name="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
                required
              />

              <button
                type="button"
                className="pw-toggle"
                aria-label={showPw ? "Hide password" : "Show password"}
                aria-pressed={showPw}
                onClick={() => setShowPw((v) => !v)}
              >
                {showPw ? (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
                    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 3l18 18" />
                    <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
                    <path d="M9.9 5.2A11 11 0 0 1 12 5c5 0 9 7 9 7a15 15 0 0 1-3.1 3.8" />
                    <path d="M6.6 6.6C4.3 8.1 3 12 3 12s4 7 9 7a9 9 0 0 0 3.1-.6" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
                    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                )}
              </button>

            </span>
          </label>

          <button type="button" className="forgot" onClick={() => setHelp("forgot")}>
            Forgot password?
          </button>

          {error && <p className="login-error" role="alert">{error}</p>}
          {!error && notice && <p className="login-notice" role="status">{notice}</p>}

          <button type="submit" className="signin" disabled={loading}>
            {loading ? "Processing…" : "Sign in"}
          </button>
        </form>
        
        {onLive && (
          <button type="button" className="live-btn" onClick={onLive}>
            <span className="live-dot" aria-hidden="true" />
            Live Monitoring
          </button>
        )}

        <p className="contact">
          Don’t have an account?{" "}
          <button type="button" className="contact-link" onClick={() => setHelp("contact")}>
            Contact Admin
          </button>
        </p>

        {onVisitor && (
          <button type="button" className="visitor-btn" onClick={onVisitor}>
            Continue as visitor (sample data)
          </button>
        )}
      </div>

      {help && (
        <div className="lg-overlay" onClick={() => setHelp(null)}>
          <div
            className="lg-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="lg-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="lg-modal-title" className="lg-modal-title">
              {help === "forgot" ? "Forgot your password?" : "Need an account?"}
            </h2>
            <p className="lg-modal-text">
              {help === "forgot"
                ? "Passwords can only be reset by your admin. Please contact your admin directly, and tell them your username."
                : "Accounts are created by your admin. Please contact your admin directly to get access."}
            </p>
            <button type="button" className="lg-modal-btn" autoFocus onClick={() => setHelp(null)}>
              OK, I understand
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
