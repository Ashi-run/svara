import AvatarGame from "../exercises/AvatarGame";

/**
 * Step 1 of the daily session. Reuses AvatarGame's balloon-breath mechanic
 * (lib/volumeMeter.js underneath) unchanged - this file only adds the
 * embedded/onContinue wiring AvatarGame gained for exactly this purpose.
 */
export default function WarmUpStep({ onComplete }) {
  return <AvatarGame embedded onContinue={onComplete} />;
}
