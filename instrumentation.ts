/**
 * Runs once when the Next.js server starts (next dev / next start).
 * Used to boot the in-process scheduler.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;

  const { startScheduler } = await import("./lib/scheduler");
  startScheduler();

  // Detect yt-dlp / ffmpeg in the background so the status endpoints answer
  // immediately after startup.
  void import("./lib/tools")
    .then((tools) => tools.getTools())
    .catch(() => undefined);
}
