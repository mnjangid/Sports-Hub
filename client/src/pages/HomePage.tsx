import Hero from "../components/landing/Hero.tsx";
import Collage from "../components/landing/Collage";
import RolesCurve from "../components/landing/RolesCurve.tsx";
import AndSection from "../components/landing/AndSection";
import HowItWorks from "../components/landing/HowItWorks";
import JoinCta from "../components/landing/JoinCta";

export default function HomePage() {
  return (
    <main>
      <Hero />
      <Collage />
      <RolesCurve />
      <AndSection />
      <HowItWorks />
      <JoinCta />
    </main>
  );
}
