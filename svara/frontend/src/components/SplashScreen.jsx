import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Logo from "./Logo";

/**
 * Plays /svara-logo.mp4 on a white background for ~3s, then fades out.
 *
 * NOTE: no logo video file exists in this project yet. Add one at
 * `frontend/public/svara-logo.mp4` (referenced below as `/svara-logo.mp4`).
 * Until then, this gracefully falls back to an animated text wordmark using
 * the app's own teal identity, rather than breaking or showing a broken
 * video icon - the ~3s timing and fade-out behavior work identically either
 * way, so nothing else needs to change once the real video is added.
 */
export default function SplashScreen({ onFinish }) {
  const [videoFailed, setVideoFailed] = useState(false);
  const [visible, setVisible] = useState(true);
  const videoRef = useRef(null);
  const timeoutRef = useRef(null);

  useEffect(() => {
    // Hard 2.5s ceiling regardless of video length/failure, so a broken or
    // missing asset can never strand the user on the splash screen.
    timeoutRef.current = setTimeout(() => setVisible(false), 2500);
    return () => clearTimeout(timeoutRef.current);
  }, []);

  useEffect(() => {
    if (!visible) {
      const t = setTimeout(onFinish, 500); // let the fade-out transition finish
      return () => clearTimeout(t);
    }
  }, [visible, onFinish]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className="splash-screen"
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.5, ease: "easeInOut" }}
        >
          {!videoFailed ? (
            <video
              ref={videoRef}
              className="splash-video"
              src="/svara-logo.mp4"
              autoPlay
              muted
              playsInline
              onError={() => setVideoFailed(true)}
            />
          ) : (
            <motion.div
              className="splash-fallback"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.6, ease: "easeOut" }}
            >
              <Logo size={72} />
              <span className="splash-tagline">Find your voice again</span>
            </motion.div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
