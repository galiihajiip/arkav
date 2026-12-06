import { useEffect } from "react";
import { AppShell } from "./app/AppShell";
import { AuthProvider, PrefsProvider, useAuth, useT } from "./app/context";
import { navigate, useRoute } from "./app/router";
import { Loading, LinkButton, Page } from "./components/ui";
import { PwaProvider } from "./pwa/pwa";
import { LoginScreen, RegisterScreen, WelcomeScreen } from "./screens/Auth";
import { ExerciseScreen } from "./screens/Exercise";
import { GalleryScreen } from "./screens/Gallery";
import { FaceScreen } from "./screens/Face";
import { SpeechScreen } from "./screens/Speech";
import { CognitionScreen } from "./screens/Cognition";
import { MirrorScreen } from "./screens/Mirror";
import { ObserveScreen } from "./screens/Observe";
import { ReviewScreen } from "./screens/Personal";
import { AdlScreen } from "./screens/Adl";
import { AacScreen } from "./screens/Aac";
import { WeakHandScreen } from "./screens/WeakHand";
import { FunctionTestScreen } from "./screens/FTest";
import { SensorScreen } from "./screens/Sensor";
import { EmgScreen } from "./screens/Emg";
import { JournalScreen } from "./screens/Journal";
import { LearnScreen } from "./screens/Learn";
import { AskScreen } from "./screens/Coach";
import { GamesScreen } from "./screens/Games";
import { SessionDetailScreen } from "./screens/SessionDetail";
import { HelpScreen } from "./screens/Help";
import { EmergencyScreen } from "./screens/Emergency";
import { BeFastScreen } from "./screens/BeFast";
import { PrivacyScreen } from "./screens/Privacy";
import { SafetyGate } from "./safety/SafetyUi";
import { LinkCodeScreen, MemberHome, PatientDetailScreen, PatientHome, ProgressScreen } from "./screens/Home";
import { OnboardingScreen } from "./screens/Onboarding";
import { SettingsScreen } from "./screens/Settings";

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
    default:
      return <Page title={t("notFound.title")} lead={t("notFound.body")} primary={<LinkButton variant="primary" block href="#/">{t("common.toHome")}</LinkButton>} />;
  }
}

function Shell() {
  const route = useRoute();
  return <AppShell route={route}><Screens /></AppShell>;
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
