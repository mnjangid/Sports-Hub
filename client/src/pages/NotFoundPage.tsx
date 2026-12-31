import { Link } from "react-router-dom";

export  function NotFoundPage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[960px] flex-col items-center justify-center px-5 py-14 text-center">
      <img
        src="/images/404-stadium.webp"
        alt="404 standing on a rainy cricket pitch"
        className="w-full max-w-[820px] mix-blend-multiply"
      />
      <p className="mt-2 text-xs font-extrabold uppercase tracking-[.18em] text-primary">
       Page not found
      </p>
      <h1 className="mt-2 font-display text-4xl font-extrabold tracking-tight text-ink max-md:text-3xl">
        Rain stopped play here.
      </h1>
      <p className="mt-3 max-w-[460px] text-secondary">
        This page doesn't exist — maybe it was moved, or the link was mistyped.
      </p>
    </main>
  );
}