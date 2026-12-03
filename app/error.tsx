"use client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 px-4 text-center">
      <p className="text-sm font-medium text-brand-soft">Something went wrong</p>
      <h1 className="text-2xl font-semibold">The page could not be rendered</h1>
      <p className="max-w-md text-sm text-muted">{error.message}</p>
      <button
        type="button"
        onClick={reset}
        className="mt-2 rounded-lg border border-line-strong px-3 py-2 text-sm hover:bg-elevated"
      >
        Try again
      </button>
    </div>
  );
}
