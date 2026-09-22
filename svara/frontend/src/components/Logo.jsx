import { useState } from "react";

const EXTENSIONS = ["svg", "png", "webp"];

/**
 * Renders /logo.<ext> from the public folder, trying common extensions in
 * sequence so it works regardless of which format the real asset is in -
 * once you add your file at frontend/public/logo.svg (or .png/.webp), this
 * picks it up automatically, no code change needed. Falls back to a text
 * wordmark only if none of those exist yet.
 */
export default function Logo({ size = 28, className = "" }) {
  const [attemptIndex, setAttemptIndex] = useState(0);
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <span
        className={`logo-fallback-text ${className}`}
        style={{ fontSize: size * 0.6 }}
      >
        Svara
      </span>
    );
  }

  return (
    <img
      src={`/logo.${EXTENSIONS[attemptIndex]}`}
      alt="Svara"
      className={`logo-img ${className}`}
      style={{ height: size, width: "auto", maxWidth: "none", display: "block" }}
      onError={() => {
        if (attemptIndex < EXTENSIONS.length - 1) {
          setAttemptIndex((i) => i + 1);
        } else {
          setFailed(true);
        }
      }}
    />
  );
}
