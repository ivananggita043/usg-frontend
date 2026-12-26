import { useEffect, useRef } from "react";
import StatusBar from "./StatusBar.jsx";
import "./SplashScreen.css";

// lama splash tampil sebelum lanjut otomatis (ketuk layar untuk langsung lanjut)
const SPLASH_MS = 2500;

export default function SplashScreen({ onContinue }) {
  const go = useRef(onContinue);
  go.current = onContinue;
  const done = useRef(false);

  const next = () => {
    if (done.current) return; // hanya sekali, walau diketuk dan timer berbarengan
    done.current = true;
    go.current?.();
  };

  useEffect(() => {
    const t = setTimeout(next, SPLASH_MS);
    return () => clearTimeout(t);
  }, []);

  return (
    <button
      type="button"
      className="screen"
      onClick={next}
      aria-label="Sigma – Smart Integrated Garment Monitoring & Analytics"
    >
      <StatusBar />

      <div className="logo-block">
        <img className="logo-img" src="/logo.png" alt="Sigma logo" />
        <p className="tagline">
          Smart Integrated
          <br />
          Garment Monitoring &amp; Analytics
        </p>
      </div>
    </button>
  );
}