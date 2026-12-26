import { useState } from "react";
import { Link } from "react-router-dom";

const sports = [
  { id: "cricket", label: "Cricket · Live" },
  { id: "football", label: "Football · Soon" },
  { id: "basketball", label: "Basketball · Soon" },
  { id: "kabaddi", label: "Kabaddi · Soon" },
];

// Sample scorecard — wire this to GET /matches in the real build.
export default function LivePage() {
  const [sport, setSport] = useState("cricket");
  return (
    <main className="mx-auto max-w-[900px] px-6 pb-24 pt-[130px]">
      <Link to="/" className="btn btn-ghost border !border-line">← Back to home</Link>
      <h2 className="mb-2 mt-7 font-display text-4xl font-extrabold text-ink">Live now</h2>
      <p className="mb-7 text-secondary">Sample match — this page reads from your matches API in the real build.</p>

      <div className="rounded-[20px] border border-line bg-white p-[30px]">
        <div className="flex items-center justify-between border-b border-line py-4">
          <b className="text-ink">CSE vs ECE · Inter-Department Cricket</b>
          <span className="chip chip-live">● LIVE</span>
        </div>
        <div className="flex items-center justify-between border-b border-line py-4">
          <span>CSE innings · Over 17.2</span>
          <b className="font-display text-2xl text-ink">142/4</b>
        </div>
        <div className="flex items-center justify-between border-b border-line py-4">
          <span>Last balls</span><b className="text-ink">1 · 4 · 6 · 0 · W · 2</b>
        </div>
        <div className="flex items-center justify-between py-4">
          <span>Target 169 · Required run rate</span><b className="text-ink">10.12</b>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap gap-2.5">
        {sports.map((s) => (
          <button key={s.id} onClick={() => setSport(s.id)}
            className={`rounded-full px-5 py-2.5 font-bold transition ${
              sport === s.id ? "bg-primary text-white" : "bg-subtle text-body hover:bg-soft"}`}>
            {s.label}
          </button>
        ))}
      </div>
    </main>
  );
}
