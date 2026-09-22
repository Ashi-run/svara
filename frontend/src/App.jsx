import React, { useState } from "react";
import ConsentScreen from "./components/ConsentScreen";
import SplashScreen from "./components/SplashScreen";
import Onboarding from "./components/Onboarding";
import TopNav from "./components/TopNav";
import BottomNav from "./components/BottomNav";
import OfflineBanner from "./components/OfflineBanner";
import BackendStatusBanner from "./components/BackendStatusBanner";
import ErrorBoundary from "./components/ErrorBoundary";
import Home from "./pages/Home";
import ParentView from "./pages/ParentView";
import Profile from "./pages/Profile";
import DataCollection from "./pages/DataCollection";
import ProgressDashboard from "./pages/ProgressDashboard";
import WordDetailPage from "./pages/WordDetailPage";
import ClinicianView from "./pages/ClinicianView";
import PracticeHub from "./practice/PracticeHub";
import DailySessionRunner from "./practice/DailySessionRunner";
import Help from "./pages/Help";
import VoiceReconstruction from "./practice/exercises/VoiceReconstruction";
import { useDarkMode } from "./hooks/useDarkMode";
import { useViewMode } from "./hooks/useViewMode";
import { useRoute } from "./lib/router";
import { getSetting, setSetting } from "./lib/db";

export default function App() {
  const [consentChecked, setConsentChecked] = useState(false);
  const [consentGiven, setConsentGiven] = useState(false);
  const [splashDone, setSplashDone] = useState(false);
  const [onboardingChecked, setOnboardingChecked] = useState(false);
  const [onboardingDone, setOnboardingDone] = useState(false);

  const { dark, toggle } = useDarkMode();
  const { viewMode, setViewMode } = useViewMode();
  const { path, navigate } = useRoute("/home");

  React.useEffect(() => {
    (async () => {
      const [accepted, sawSplash, onboarded] = await Promise.all([
        getSetting("consentAccepted", false),
        getSetting("hasSeenSplash", false),
        getSetting("hasCompletedOnboarding", false),
      ]);
      setConsentGiven(!!accepted);
      setConsentChecked(true);
      setSplashDone(!!sawSplash); // if already seen, skip straight past it
      setOnboardingDone(!!onboarded);
      setOnboardingChecked(true);
    })();
  }, []);

  const handleAccept = async () => {
    await setSetting("consentAccepted", true);
    setConsentGiven(true);
  };

  const handleSplashFinish = async () => {
    await setSetting("hasSeenSplash", true);
    setSplashDone(true);
  };

  const handleOnboardingComplete = async () => {
    await setSetting("hasCompletedOnboarding", true);
    setOnboardingDone(true);
  };

  // 1. Splash - first launch only, before anything else
  if (!splashDone) {
    return <SplashScreen onFinish={handleSplashFinish} />;
  }

  // 2. Consent gate - existing behavior, unchanged
  if (!consentChecked) {
    return <div className="min-h-screen w-full bg-[#F7F5F1] dark:bg-[#1C1B18]" />;
  }
  if (!consentGiven) {
    return <ConsentScreen onAccept={handleAccept} />;
  }

  // 3. Onboarding - first launch only, after consent
  if (onboardingChecked && !onboardingDone) {
    return <Onboarding onComplete={handleOnboardingComplete} />;
  }

  // 4. Main app, router-driven
  // Redesign: Practice tab now lands directly on the tools hub
  // ("/practice"); the 5-step guided session lives at "/practice/session"
  // and is reached via the "Today's session" link inside the hub - the
  // mirror image of the old "More tools" link that used to sit inside the
  // session runner. Any other "/practice/:id" still resolves an
  // individual exercise from the hub. "/practice/more" is kept as a
  // working alias (same hub) for any old links/bookmarks.
  const practiceExerciseId =
    path.startsWith("/practice/") && path !== "/practice/more" && path !== "/practice/session"
      ? path.slice("/practice/".length)
      : null;

  const renderPage = () => {
    if (path === "/practice/session") {
      return (
        <DailySessionRunner
          onGoToMoreTools={() => navigate("/practice")}
          onGoHome={() => navigate("/home")}
          onGoToProgress={() => navigate("/progress")}
        />
      );
    }
    if (path === "/practice" || path === "/practice/more" || path.startsWith("/practice/")) {
      return (
        <PracticeHub
          activeExercise={practiceExerciseId}
          onExerciseChange={(id) => navigate(id ? `/practice/${id}` : "/practice")}
          onOpenTodaySession={() => navigate("/practice/session")}
        />
      );
    }
    if (path.startsWith("/progress/word/")) {
      const word = decodeURIComponent(path.slice("/progress/word/".length));
      return <WordDetailPage word={word} onBack={() => navigate("/progress")} />;
    }
    switch (path) {
      case "/home":
        return viewMode === "parent" ? (
          <ParentView navigate={navigate} />
        ) : (
          <Home navigate={navigate} />
        );
      case "/reconstruct":
        return <VoiceReconstruction onBack={() => navigate("/home")} />;
      case "/help":
        return <Help />;
      case "/progress":
        return <ProgressDashboard navigate={navigate} />;
      case "/profile":
        return (
          <Profile
            navigate={navigate}
            dark={dark}
            toggleDark={toggle}
            viewMode={viewMode}
            setViewMode={setViewMode}
          />
        );
      case "/data-collection":
        return <DataCollection />;
      case "/clinician":
        return <ClinicianView navigate={navigate} />;
      default:
        return <Home navigate={navigate} />;
    }
  };

  const showBackToProfile = path === "/data-collection" || path === "/clinician";

  return (
    <div
      className="min-h-screen w-full bg-[#F7F5F1] dark:bg-[#1C1B18] text-[#262624] dark:text-[#EDEAE2] pb-20"
      style={{ fontFamily: "'Inter', sans-serif" }}
    >
      <TopNav dark={dark} onToggleDark={toggle} onProfileClick={() => navigate("/profile")} />
      <OfflineBanner />
      <BackendStatusBanner />
      {showBackToProfile && (
        <div className="app-shell" style={{ paddingBottom: 0 }}>
          <button className="back-btn" onClick={() => navigate("/profile")}>
            ← Back to Profile
          </button>
        </div>
      )}
      {/* Keyed on `path`: a crash on one screen no longer leaves the whole
          app blank - navigating anywhere (Back, bottom nav, this boundary's
          own "Go home") mounts a fresh boundary for the new screen. */}
      <ErrorBoundary key={path} onGoHome={() => navigate("/home")}>
        {renderPage()}
      </ErrorBoundary>
      <BottomNav active={path} onNavigate={navigate} />
    </div>
  );
}
