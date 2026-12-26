import { andBoxes } from "../../data/landing";

export default function AndSection() {
  return (
    <section className="bg-night py-24 max-md:py-16">
      <div className="wrap">
        <div className="font-display text-2xl font-extrabold text-white">And…</div>
        <h2 className="mt-3 max-w-[760px] font-display text-[clamp(32px,4.4vw,54px)] font-extrabold leading-[1.08] text-white">
          A <em className="text-primary">scorebook</em> became a <em className="text-primary">system</em>.
        </h2>
        <p className="mt-5 max-w-[640px] text-[17px] leading-relaxed text-night-text">
          Campus sport runs on WhatsApp forwards and paper scorebooks — then the fest
          ends and the records vanish. SportsHub keeps the whole story.
        </p>
        <div className="mt-12 grid grid-cols-4 gap-4 max-lg:grid-cols-2 max-sm:grid-cols-1">
          {andBoxes.map((b) => (
            <div key={b.title} className="rounded-2xl bg-white p-7">
              <div className="font-display text-[30px] font-extrabold text-black">{b.title}</div>
              <p className="mt-2 leading-relaxed text-box-text">{b.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
