import {
  Wind,
  Trophy,
  Sparkles,
  Rocket,
  Bird,
  Moon,
  Smile,
  Video,
  PartyPopper,
  Star,
  Search,
  Map as MapIcon,
} from "lucide-react";

/**
 * Real illustration files (see assets/illustrations/README.md) are picked
 * up automatically once dropped in - eager:false + import.meta.glob means
 * this doesn't need a code change per asset, and a missing file falls back
 * to a colorful placeholder instead of a broken <img> or a blank card, per
 * the "no blank screens" stability requirement.
 */
const files = import.meta.glob("../assets/illustrations/*.{png,svg,jpg,jpeg}", {
  eager: true,
  query: "?url",
  import: "default",
});

function resolveUrl(name) {
  const entry = Object.entries(files).find(([path]) => path.endsWith(`/${name}`));
  return entry ? entry[1] : null;
}

const FALLBACK_ICONS = {
  balloon: PartyPopper,
  breathing: Wind,
  mirror: Video,
  lips: Smile,
  tongue: Smile,
  trophy: Trophy,
  stars: Star,
  rocket: Rocket,
  duck: Bird,
  pig: Bird,
  moon: Moon,
  rainbow: Sparkles,
  detective: Search,
  map: MapIcon,
};

/**
 * name: base filename without extension, e.g. "balloon" -> looks for
 * balloon.png/.svg/.jpg in assets/illustrations.
 * zone: optional data-zone value ("warmup" | "sounds" | "words" |
 * "sentences" | "celebration") to tint the placeholder consistently with
 * the surrounding card.
 */
export default function Illustration({ name, zone, size = 96, className = "", alt, fill = false }) {
  const url = resolveUrl(`${name}.png`) || resolveUrl(`${name}.svg`) || resolveUrl(`${name}.jpg`);
  const Icon = FALLBACK_ICONS[name] || Sparkles;

  return (
    <div
      className={`illustration-frame ${className}`}
      data-zone={zone}
      style={fill ? { width: "100%", height: "100%" } : { width: size, height: size }}
    >
      {url ? (
        <img src={url} alt={alt || name} />
      ) : (
        <Icon className="illustration-placeholder-icon" style={{ width: size * 0.45, height: size * 0.45 }} />
      )}
    </div>
  );
}
