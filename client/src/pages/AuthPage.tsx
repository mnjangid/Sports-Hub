import { useEffect, useState, type FormEvent, type InputHTMLAttributes } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { getPostAuthRedirect, getRoleForPath, getValidRoles } from "../lib/roles";
import { getAuthErrorMessage, login, register } from "../services/authService";
import { listUniversities } from "../services/universityService";
import { useAppDispatch } from "../store/hooks";
import { setActiveRole, setCredentials } from "../store/slices/authSlice";
import PremiumSelect from "../components/UI/PremiumSelect";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LOGIN_BG = "/images/stadium-dusk.webp";
const REGISTER_BG = encodeURI("/images/Cricket ground dusk.webp");
const SLIDE_MS = 700;
const SLIDE = "transition-transform duration-700 ease-[cubic-bezier(.76,0,.24,1)] motion-reduce:transition-none";
const FIELD =
  "h-11 w-full rounded-xl border border-transparent bg-subtle px-4 text-base text-ink outline-none transition duration-200 placeholder:text-muted focus:border-primary focus:bg-white focus:ring-4 focus:ring-primary/15 disabled:opacity-65";

type FieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "onChange"> & {
  label: string;
  onValue: (value: string) => void;
};

function Field({ label, onValue, className = "", ...props }: FieldProps) {
  return (
    <input {...props} aria-label={label} placeholder={props.placeholder ?? label}
      onChange={(e) => onValue(e.target.value)} className={`${FIELD} ${className}`} />
  );
}

function PasswordField(props: FieldProps) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Field {...props} type={show ? "text" : "password"} className="pr-16" />
      <button type="button" onClick={() => setShow((v) => !v)}
        aria-label={`${show ? "Hide" : "Show"} ${props.label.toLowerCase()}`}
        className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer rounded-lg p-2 text-xs font-bold text-secondary hover:text-primary">
        {show ? "Hide" : "Show"}
      </button>
    </div>
  );
}

function Heading({ title, text }: { title: string; text: string }) {
  return (
    <div className="mb-4 text-center">
      <h1 className="font-display text-[clamp(28px,3.2vw,34px)] font-extrabold text-ink">{title}</h1>
      <p className="mt-1 text-sm text-secondary">{text}</p>
    </div>
  );
}

function Alert({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div role="alert" className="shake mb-4 rounded-xl bg-[#FDECEA] px-4 py-3 text-sm font-semibold text-live">
      {message}
    </div>
  );
}

function SubmitButton({ pending, disabled, idle, busy }: { pending: boolean; disabled?: boolean; idle: string; busy: string }) {
  return (
    <button type="submit" disabled={pending || disabled}
      className="!mt-5 flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary text-sm font-bold text-white transition duration-200 hover:brightness-110 active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-65">
      {pending && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
      {pending ? busy : idle}
    </button>
  );
}

type SharedProps = { email: string; setEmail: (value: string) => void };

function LoginForm({ email, setEmail, fromPath, justRegistered }: SharedProps & { fromPath?: string; justRegistered: boolean }) {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: login,
    onSuccess: (data) => {
      const validRoles = getValidRoles(data.user.roles);
      if (validRoles.length === 0) {
        setError("Your account has no workspace role yet. Contact your administrator.");
        return;
      }
      dispatch(setCredentials({ token: data.token, user: data.user }));
      const destination = getPostAuthRedirect(data.user, null, fromPath) ?? "/select-role";
      const role = getRoleForPath(destination);
      if (role && validRoles.includes(role)) dispatch(setActiveRole(role));
      navigate(destination, { replace: true });
    },
  });

  const edit = (set: (v: string) => void) => (value: string) => {
    set(value);
    setError(null);
    mutation.reset();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    mutation.reset();
    const trimmed = email.trim();
    if (!trimmed || !password) return setError("Enter your email and password.");
    if (!EMAIL_REGEX.test(trimmed)) return setError("Enter a valid email address.");
    mutation.mutate({ email: trimmed, password });
  };

  return (
    <>
      <Heading title="Welcome back" text="Sign in to manage your matches and teams." />
      {justRegistered && (
        <div role="status" className="mb-4 rounded-xl bg-soft px-4 py-3 text-sm font-semibold text-deep">
          Account created. Sign in to continue.
        </div>
      )}
      <Alert message={error ?? (mutation.isError ? getAuthErrorMessage(mutation.error) : null)} />
      <form onSubmit={submit} noValidate className="space-y-3">
        <Field label="Email address" type="email" autoComplete="email" value={email} onValue={edit(setEmail)} disabled={mutation.isPending} />
        <PasswordField label="Password" autoComplete="current-password" value={password} onValue={edit(setPassword)} disabled={mutation.isPending} />
        <SubmitButton pending={mutation.isPending} idle="Sign in" busy="Signing in…" />
      </form>
    </>
  );
}

function RegisterForm({ email, setEmail, onCreated }: SharedProps & { onCreated: () => void }) {
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [universityId, setUniversityId] = useState("");
  const [error, setError] = useState<string | null>(null);

  const query = useQuery({ queryKey: ["universities"], queryFn: listUniversities, staleTime: 5 * 60_000 });
  const universities = query.data ?? [];
  const selectedId = universityId || (universities.length === 1 ? universities[0].id : "");

  const mutation = useMutation({ mutationFn: register, onSuccess: onCreated });
  const locked = mutation.isPending || mutation.isSuccess;

  const edit = (set: (v: string) => void) => (value: string) => {
    set(value);
    setError(null);
    if (mutation.isError) mutation.reset();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    mutation.reset();
    const name = fullName.trim();
    const trimmed = email.trim();
    if (!name) return setError("Enter your full name.");
    if (!EMAIL_REGEX.test(trimmed)) return setError("Enter a valid email address.");
    if (!selectedId) return setError("Select your university.");
    if (password.length < 8) return setError("Use at least 8 characters for your password.");
    if (password !== confirm) return setError("Your passwords don’t match.");
    mutation.mutate({ fullName: name, email: trimmed, password, universityId: selectedId });
  };

  return (
    <>
      <Heading title="Create your account" text="Join your university’s sports community." />
      <Alert message={error ?? (mutation.isError ? getAuthErrorMessage(mutation.error, "We couldn’t create your account. Try again.") : null)} />
      <form onSubmit={submit} noValidate className="space-y-3">
        <Field label="Full name" autoComplete="name" value={fullName} onValue={edit(setFullName)} disabled={locked} />
        <Field label="Email address" type="email" autoComplete="email" value={email} onValue={edit(setEmail)} disabled={locked} />
        {query.isLoading ? (
          <div className={`${FIELD} flex items-center text-secondary`}>Loading universities…</div>
        ) : query.isError ? (
          <div className="rounded-xl bg-[#FDECEA] px-4 py-3 text-sm text-live">
            Universities didn’t load.{" "}
            <button type="button" onClick={() => query.refetch()} className="font-bold underline">Retry</button>
          </div>
        ) : universities.length === 0 ? (
          <div className="rounded-xl bg-subtle px-4 py-3 text-sm text-secondary">No universities are open for registration yet.</div>
        ) : (
          <PremiumSelect id="register-university" value={selectedId} placeholder="Select your university"
            options={universities.map((u) => ({ value: u.id, label: u.name }))}
            disabled={locked} onChange={edit(setUniversityId)} />
        )}
        <PasswordField label="Password" placeholder="Password (8+ characters)" autoComplete="new-password" value={password} onValue={edit(setPassword)} disabled={locked} />
        <PasswordField label="Confirm password" autoComplete="new-password" value={confirm} onValue={edit(setConfirm)} disabled={locked} />
        <SubmitButton pending={mutation.isPending} disabled={locked || universities.length === 0} idle="Create account" busy="Creating account…" />
      </form>
    </>
  );
}

export default function AuthPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const isRegister = location.pathname === "/register";
  const fromPath = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;

  const [email, setEmail] = useState("");
  const [justRegistered, setJustRegistered] = useState(false);
  // The form on screen lags the route, so it swaps while the image covers it.
  const [showRegister, setShowRegister] = useState(isRegister);
  const switching = showRegister !== isRegister;

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(() => setShowRegister(isRegister), reduced ? 0 : SLIDE_MS / 2);
    if (isRegister) setJustRegistered(false);
    return () => clearTimeout(timer);
  }, [isRegister]);

  const handleCreated = () => {
    setJustRegistered(true);
    navigate("/login", { replace: true, state: location.state });
  };

  const slides = [
    { src: LOGIN_BG, active: !isRegister, title: "Every match, from first ball to final result.", text: "Tournaments, teams and live scoring for your whole university." },
    { src: REGISTER_BG, active: isRegister, title: "Your season starts here.", text: "Find your team, follow fixtures and never miss a match." },
  ];

  return (
    <main className="flex min-h-[calc(100svh-80px)] items-center justify-center bg-paper px-4 pb-6 pt-24 sm:px-6">
      <div className="rise w-full max-w-[440px] rounded-[28px] bg-white p-3 shadow-card md:max-w-[980px] md:p-3">
        <div className="relative flex flex-col gap-3 md:block md:h-[560px]">
          <aside className={`relative z-10 min-h-[180px] overflow-hidden rounded-[20px] bg-primary md:absolute md:inset-y-0 md:left-0 md:w-[calc(50%-6px)] ${SLIDE} ${isRegister ? "md:translate-x-[calc(100%+12px)]" : "md:translate-x-0"}`}>
            {slides.map((s) => (
              <div key={s.src} aria-hidden={!s.active}
                className={`absolute inset-0 transition-opacity duration-700 ${s.active ? "opacity-100" : "opacity-0"}`}>
                <img src={s.src} alt="" className="h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = "none"; }} />
                <div className="absolute inset-0 bg-gradient-to-b from-black/65 via-black/25 to-black/60" />
                <div className="absolute inset-x-8 top-10 hidden md:block">
                  <p className="font-display text-[40px] font-extrabold leading-[1.15] text-white">{s.title}</p>
                  <p className="mt-5 max-w-[320px] text-sm leading-relaxed text-white/90">{s.text}</p>
                </div>
              </div>
            ))}
          </aside>

          <section className={`flex flex-col justify-center rounded-[20px] bg-white px-3 py-4 sm:px-8 md:absolute md:inset-y-0 md:right-0 md:w-[calc(50%-6px)] ${SLIDE} ${isRegister ? "md:-translate-x-[calc(100%+12px)]" : "md:translate-x-0"}`}>
            <div className={`transition-opacity duration-300 motion-reduce:transition-none ${switching ? "pointer-events-none opacity-0" : "opacity-100"}`}>
              {showRegister ? (
                <RegisterForm email={email} setEmail={setEmail} onCreated={handleCreated} />
              ) : (
                <LoginForm email={email} setEmail={setEmail} fromPath={fromPath} justRegistered={justRegistered} />
              )}
              <div className="mt-4 text-center text-sm">
                <p className="text-secondary">
                  {showRegister ? "Already have an account?" : "New to SportsHub?"}{" "}
                  <Link to={showRegister ? "/login" : "/register"} state={location.state} className="font-bold text-primary hover:underline">
                    {showRegister ? "Sign in" : "Create an account"}
                  </Link>
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}