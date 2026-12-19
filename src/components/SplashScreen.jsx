import StatusBar from "./StatusBar.jsx";
import "./SplashScreen.css";

export default function SplashScreen({ onContinue }) {
  return (
    <button
      type="button"
      className="screen"
      onClick={onContinue}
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