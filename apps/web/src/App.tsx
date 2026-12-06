import { lazy, Suspense, useEffect } from "react";
import { AppShell } from "./app/AppShell";
import { AuthProvider, PrefsProvider, useAuth, useT } from "./app/context";
import { navigate, useRoute } from "./app/router";
import { Loading, LinkButton, Page } from "./components/ui";
import { PwaProvider } from "./pwa/pwa";
import { LoginScreen, RegisterScreen, WelcomeScreen } from "./screens/Auth";
import { HelpScreen } from "./screens/Help";
import { EmergencyScreen } from "./screens/Emergency";
import { SafetyGate } from "./safety/SafetyUi";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { LinkCodeScreen, MemberHome, PatientDetailScreen, PatientHome, ProgressScreen } from "./screens/Home";
import { SettingsScreen } from "./screens/Settings";

// Module screens load on first use (code splitting, Block 16); the service worker precaches every chunk, so they
// still open offline. Home, Auth, Help, Emergency and Settings stay in the main bundle (first screens, emergencies).
const ExerciseScreen = lazy(() => import("./screens/Exercise").then((m) => ({ default: m.ExerciseScreen })));
const GalleryScreen = lazy(() => import("./screens/Gallery").then((m) => ({ default: m.GalleryScreen })));
const FaceScreen = lazy(() => import("./screens/Face").then((m) => ({ default: m.FaceScreen })));
const SpeechScreen = lazy(() => import("./screens/Speech").then((m) => ({ default: m.SpeechScreen })));
const CognitionScreen = lazy(() => import("./screens/Cognition").then((m) => ({ default: m.CognitionScreen })));
const MirrorScreen = lazy(() => import("./screens/Mirror").then((m) => ({ default: m.MirrorScreen })));
const ObserveScreen = lazy(() => import("./screens/Observe").then((m) => ({ default: m.ObserveScreen })));
const ReviewScreen = lazy(() => import("./screens/Personal").then((m) => ({ default: m.ReviewScreen })));
const AdlScreen = lazy(() => import("./screens/Adl").then((m) => ({ default: m.AdlScreen })));
const AacScreen = lazy(() => import("./screens/Aac").then((m) => ({ default: m.AacScreen })));
const WeakHandScreen = lazy(() => import("./screens/WeakHand").then((m) => ({ default: m.WeakHandScreen })));
const FunctionTestScreen = lazy(() => import("./screens/FTest").then((m) => ({ default: m.FunctionTestScreen })));
const SensorScreen = lazy(() => import("./screens/Sensor").then((m) => ({ default: m.SensorScreen })));
const EmgScreen = lazy(() => import("./screens/Emg").then((m) => ({ default: m.EmgScreen })));
const JournalScreen = lazy(() => import("./screens/Journal").then((m) => ({ default: m.JournalScreen })));
const LearnScreen = lazy(() => import("./screens/Learn").then((m) => ({ default: m.LearnScreen })));
const AskScreen = lazy(() => import("./screens/Coach").then((m) => ({ default: m.AskScreen })));
const GamesScreen = lazy(() => import("./screens/Games").then((m) => ({ default: m.GamesScreen })));
const SessionDetailScreen = lazy(() => import("./screens/SessionDetail").then((m) => ({ default: m.SessionDetailScreen })));
const BeFastScreen = lazy(() => import("./screens/BeFast").then((m) => ({ default: m.BeFastScreen })));
const PrivacyScreen = lazy(() => import("./screens/Privacy").then((m) => ({ default: m.PrivacyScreen })));
const DemoScreen = lazy(() => import("./screens/Demo").then((m) => ({ default: m.DemoScreen })));
const OnboardingScreen = lazy(() => import("./screens/Onboarding").then((m) => ({ default: m.OnboardingScreen })));

function Screens() {
  const route = useRoute();
  const { status, user, patient } = useAuth();
  const { t } = useT();
  const onboarded = Boolean((patient?.profile.extra as { onboarded?: boolean } | undefined)?.onboarded);

  // Redirects: anonymous users start at Welcome; a new patient finishes onboarding first.
  useEffect(() => {
    if (status === "loading") return;
    const needsAuth = ["home", "progress", "onboarding", "link", "patient", "session", "review", "privacy"].includes(route.name);
    if (status === "anon" && needsAuth) navigate("welcome");
    if (status === "authed" && (route.name === "welcome" || route.name === "login" || route.name === "register")) navigate("home");
    if (status === "authed" && user?.role === "patient" && !onboarded && route.name === "home") navigate("onboarding");
  }, [status, route.name, user?.role, onboarded]);

  if (status === "loading") return <Loading label={t("common.loading")} />;
  switch (route.name) {
    case "welcome": return <WelcomeScreen />;
    case "login": return <LoginScreen />;
    case "register": return <RegisterScreen />;
    case "onboarding": return <OnboardingScreen />;
    case "home": return user?.role === "patient" ? <PatientHome /> : user ? <MemberHome /> : <WelcomeScreen />;
    case "progress": return <ProgressScreen />;
    case "exercise": return <SafetyGate route={route}><ExerciseScreen /></SafetyGate>;
    case "settings": return <SettingsScreen />;
    case "help": return <HelpScreen />;
    case "emergency": return <EmergencyScreen route={route} />;
    case "befast": return <BeFastScreen />;
    case "privacy": return <PrivacyScreen />;
    case "link": return <LinkCodeScreen />;
    case "games": return <SafetyGate route={route}><GamesScreen /></SafetyGate>;
    case "face": return <FaceScreen />;
    case "speech": return <SpeechScreen />;
    case "cognition": return <CognitionScreen />;
    case "mirror": return <SafetyGate route={route}><MirrorScreen /></SafetyGate>;
    case "observe": return <SafetyGate route={route}><ObserveScreen /></SafetyGate>;
    case "review": return <ReviewScreen id={route.params.id!} />;
    case "adl": return <SafetyGate route={route}><AdlScreen /></SafetyGate>;
    case "aac": return <AacScreen />;
    case "weakhand": return <WeakHandScreen />;
    case "ftest": return <FunctionTestScreen />;
    case "sensor": return <SafetyGate route={route}><SensorScreen /></SafetyGate>;
    case "emg": return <SafetyGate route={route}><EmgScreen /></SafetyGate>;
    case "journal": return <JournalScreen />;
    case "learn": return <LearnScreen />;
    case "ask": return <AskScreen />;
    case "session": return <SessionDetailScreen id={route.params.id!} />;
    case "patient": return <PatientDetailScreen id={route.params.id!} />;
    case "gallery": return <GalleryScreen />;
    case "demo": return <DemoScreen />;
    default:
      return <Page title={t("notFound.title")} lead={t("notFound.body")} primary={<LinkButton variant="primary" block href="#/">{t("common.toHome")}</LinkButton>} />;
  }
}

function Shell() {
  const route = useRoute();
  const { t } = useT();
  return (
    <AppShell route={route}>
      {/* A new boundary per route: a crash in one screen never blocks navigating to another. */}
      <ErrorBoundary key={route.path}>
        <Suspense fallback={<Loading label={t("common.loading")} />}><Screens /></Suspense>
      </ErrorBoundary>
    </AppShell>
  );
}

export function App() {
  return (
    <PrefsProvider>
      <PwaProvider>
        <AuthProvider>
          <Shell />
        </AuthProvider>
      </PwaProvider>
    </PrefsProvider>
  );
}
