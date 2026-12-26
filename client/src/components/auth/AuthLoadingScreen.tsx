export default function AuthLoadingScreen() {
  return (
    <main className="flex min-h-[calc(100svh-80px)] items-center justify-center bg-paper px-4 pb-16 pt-28">
      <div className="card shadow-card w-full max-w-[400px] text-center">
        <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-3 border-soft border-t-primary" />
        <p className="font-display text-lg font-bold text-ink">
          Checking your session...
        </p>
        <p className="mt-1 text-sm text-secondary">
          Please wait a moment.
        </p>
      </div>
    </main>
  );
}
