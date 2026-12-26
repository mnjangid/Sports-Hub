import { memo, useCallback, useEffect, useRef } from "react";
import { Lottie, type LottieHandle } from "lottie-react";
import logoAnimation from "../../assets/balllogo.json";


const REST_MS = 20000;

function LogoMark({ className = "h-10 w-10 max-md:h-9 max-md:w-9" }: { className?: string }) {
  const ref = useRef<LottieHandle>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleReplay = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      ref.current?.seek(0);
      ref.current?.play();
    }, REST_MS);
  }, []);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  return (
    <Lottie
      lottieRef={ref}
      src={logoAnimation}
      loop={false}
      autoplay
      subscriptions={{ complete: scheduleReplay }}
      className={`shrink-0 ${className}`}
      aria-hidden
    />
  );
}

// memo: navbar re-renders on scroll must never restart/freeze the logo
export default memo(LogoMark);