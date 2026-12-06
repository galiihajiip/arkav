import { defineConfig, devices } from "@playwright/test";
import { FAKE_ADL_CAMERA, FAKE_ARM_CAMERA, FAKE_AVATAR_CAMERA, FAKE_CAMERA, FAKE_MIC } from "./e2e/global-setup";

// Runs against the Docker stack (`make up`). Caddy uses a local CA, so certificate errors are ignored in tests only.
export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: { baseURL: process.env.REGAIN_BASE_URL ?? "https://localhost", ignoreHTTPSErrors: true, trace: "retain-on-failure", actionTimeout: 60_000 },
  projects: [
    {
      // Same as camera-chromium but with the real GPU (Metal/ANGLE) instead of headless software rendering.
      name: "camera-chromium-gpu",
      testMatch: /perf\.spec\.ts/,
      use: {
        ...devices["Desktop Chrome"], locale: "id-ID",
        launchOptions: { args: ["--ignore-certificate-errors", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${FAKE_CAMERA}`, "--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=metal", "--enable-unsafe-webgpu"] },
      },
    },
    {
      name: "camera-chromium",
      testMatch: /(exercise|perf|journey|hand|face|personal|roles|safety|golden|chaos)\.spec\.ts/,
      use: {
        ...devices["Desktop Chrome"], locale: "id-ID",
        launchOptions: { args: ["--ignore-certificate-errors", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${FAKE_CAMERA}`, "--autoplay-policy=no-user-gesture-required"] },
      },
    },
    // --ignore-certificate-errors also covers the service-worker script fetch (ignoreHTTPSErrors does not), so the PWA's
    // service worker really registers under Caddy's local CA in tests.
    {
      // Seated upper-body video as the webcam (pose-based exercises and games).
      name: "camera-arm-chromium",
      testMatch: /arm\.spec\.ts/,
      use: {
        ...devices["Desktop Chrome"], locale: "id-ID",
        launchOptions: { args: ["--ignore-certificate-errors", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${FAKE_ARM_CAMERA}`, "--autoplay-policy=no-user-gesture-required"] },
      },
    },
    {
      // Mirror therapy and action observation (Block 12): a seated avatar (VR-AOT) reaching up with one arm.
      name: "camera-avatar-chromium",
      testMatch: /(mirror|observe)\.spec\.ts/,
      use: {
        ...devices["Desktop Chrome"], locale: "id-ID",
        launchOptions: { args: ["--ignore-certificate-errors", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${FAKE_AVATAR_CAMERA}`, "--autoplay-policy=no-user-gesture-required"] },
      },
    },
    {
      // Daily activities (Block 12B): a seated avatar (VR-AOT) moving a can onto a box and back.
      name: "camera-adl-chromium",
      testMatch: /adl\.spec\.ts/,
      use: {
        ...devices["Desktop Chrome"], locale: "id-ID",
        launchOptions: { args: ["--ignore-certificate-errors", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${FAKE_ADL_CAMERA}`, "--autoplay-policy=no-user-gesture-required"] },
      },
    },
    {
      // Speech (Block 11): a synthetic sustained vowel as the microphone; other content is replayed through the same
      // audio graph by the page's test hook.
      name: "speech-chromium",
      testMatch: /speech\.spec\.ts/,
      use: {
        ...devices["Desktop Chrome"], locale: "id-ID",
        launchOptions: { args: ["--ignore-certificate-errors", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${FAKE_MIC}`, "--autoplay-policy=no-user-gesture-required"] },
      },
    },
    { name: "desktop-chromium", testIgnore: /(exercise|perf|journey|hand|arm|face|speech|mirror|observe|personal|adl|roles|safety|golden|chaos)\.spec\.ts/, use: { ...devices["Desktop Chrome"], locale: "id-ID", launchOptions: { args: ["--ignore-certificate-errors"] } } },
    // Other engines on the desktop (Block 16 device matrix): the shell, accessibility and the non-camera screens.
    { name: "desktop-firefox", testMatch: /(smoke|engines)\.spec\.ts/, use: { ...devices["Desktop Firefox"], locale: "id-ID" } },
    { name: "desktop-webkit", testMatch: /(smoke|engines)\.spec\.ts/, use: { ...devices["Desktop Safari"], locale: "en-US" } },
    { name: "phone-webkit", testIgnore: /(exercise|perf|journey|layout|camera-denied|hand|arm|face|speech|mirror|observe|personal|adl|roles|safety|golden|chaos)\.spec\.ts/, use: { ...devices["iPhone 15"], locale: "en-US" } },
    { name: "tablet-chromium", testIgnore: /(exercise|perf|journey|layout|camera-denied|hand|arm|face|speech|mirror|observe|personal|adl|roles|safety|golden|chaos)\.spec\.ts/, use: { ...devices["Galaxy Tab S9"], locale: "id-ID", launchOptions: { args: ["--ignore-certificate-errors"] } } },
  ],
});
