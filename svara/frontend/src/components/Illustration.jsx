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
  Utensils,
  Users,
  GraduationCap,
  Hash,
  AlertTriangle,
  MessageCircle,
  HelpCircle,
  PauseCircle,
  Radio,
  Volume2,
  Waves,
  Zap,
  MapPin,
  Ear,
  Gem,
  Droplets,
  PawPrint,
  Heart,
  Stethoscope,
  Lightbulb,
  FileText,
  PlusCircle,
  ShieldCheck,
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

/**
 * Exported so a handful of screens that build their own tightly-controlled
 * badge/frame (e.g. SessionSummaryStep's centered trophy circle, whose
 * exact centering was a specifically reported bug - see index.css's
 * .session-complete-trophy comment) can drop a real image in as plain
 * content without inheriting Illustration's own frame/background styling,
 * which would fight with a bespoke container instead of filling it.
 */
export function getIllustrationUrl(name) {
  return resolveUrl(`${name}.png`) || resolveUrl(`${name}.svg`) || resolveUrl(`${name}.jpg`);
}

const FALLBACK_ICONS = {
  balloon: PartyPopper,
  breathing: Wind,
  mirror: Video,
  lips: Smile,
  // Was also `Smile` (identical to `lips`) - Bilabials and Alveolars cards
  // in Practice Library were rendering the exact same icon. Distinct now.
  tongue: Waves,
  trophy: Trophy,
  stars: Star,
  rocket: Rocket,
  duck: Bird,
  pig: Bird,
  moon: Moon,
  rainbow: Sparkles,
  detective: Search,
  map: MapIcon,
  food: Utensils,
  family: Users,
  school: GraduationCap,
  numbers: Hash,
  difficult: AlertTriangle,
  conversation: MessageCircle,
  help: HelpCircle,
  // Target Phoneme Focus - were sharing "difficult"/"breathing" with other
  // cards (two of the three patterns rendered an identical icon). Each
  // compensatory error pattern gets its own now.
  glottal: PauseCircle,
  pharyngeal: Radio,
  hypernasal: Volume2,
  // Minimal Pair Trainer contrast types (voicing / place / nasal-oral) -
  // this screen had no illustration of any kind before.
  voicing: Zap,
  place: MapPin,
  nasaloral: Ear,
  // New games (Bubble Pop / Rocket Launch / Animal Voices / Treasure Hunt)
  // and the handful of other screens that had zero illustration coverage -
  // added in the same pass so nothing patient-facing is left with a bare
  // Sparkles default forever.
  treasure: Gem,
  bubbles: Droplets,
  animals: PawPrint,
  // ParentView / ClinicianView - the two audiences from the very first
  // asset list (parent.png / clinician.png) that never got wired up.
  parent: Heart,
  clinician: Stethoscope,
  // WordFeedbackCard's articulation cue ("Press both lips together...") -
  // the "mouth-guide.png" from the original asset list, finally used
  // where it actually belongs: right next to the cue text itself.
  "mouth-guide": Lightbulb,
  // Static celebratory image (distinct from ConfettiBurst's animated
  // particles) for places that want a confetti *picture*, like the
  // Progress "new milestone" banner.
  confetti: Star,
  report: FileText,
  speed: Zap,
  builder: PlusCircle,
  privacy: ShieldCheck,
};

/**
 * name: base filename without extension, e.g. "balloon" -> looks for
 * balloon.png/.svg/.jpg in assets/illustrations.
 * zone: optional data-zone value ("warmup" | "sounds" | "words" |
 * "sentences" | "celebration") to tint the placeholder consistently with
 * the surrounding card.
 * accentColor/accentSoft: optional direct color override for screens that
 * aren't one of the five session zones (e.g. Practice Library category
 * cards, which each get their own accent from lib/practiceLibraryData.js)
 * - takes precedence over `zone` when both are given.
 */
export default function Illustration({ name, zone, accentColor, accentSoft, size = 96, className = "", alt }) {
  const url = resolveUrl(`${name}.png`) || resolveUrl(`${name}.svg`) || resolveUrl(`${name}.jpg`);
  const Icon = FALLBACK_ICONS[name] || Sparkles;
  const accentStyle =
    accentColor || accentSoft
      ? { "--zone-color": accentColor, "--zone-color-soft": accentSoft || accentColor }
      : {};

  return (
    <div
      className={`illustration-frame ${className}`}
      data-zone={accentColor ? undefined : zone}
      style={{ width: size, height: size, ...accentStyle }}
    >
      {url ? (
        <img src={url} alt={alt || name} />
      ) : (
        <Icon className="illustration-placeholder-icon" style={{ width: size * 0.45, height: size * 0.45 }} />
      )}
    </div>
  );
}
