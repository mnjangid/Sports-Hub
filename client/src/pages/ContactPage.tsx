import { useMemo, useState, type FormEvent } from "react";
import PremiumSelect from "../components/UI/PremiumSelect";
import Toast, { useToast } from "../components/UI/Toast";
import { sendContactMessage } from "../services/contactService.ts";

const TOPICS = [
  {
    value: "BUG",
    label: "Bug related",
    placeholder:
      "Which page were you on? What did you tap, what happened, and what did you expect instead? Steps to reproduce help us fix it faster.",
  },
  {
    value: "COLLABORATION",
    label: "Collaboration",
    placeholder:
      "Tell us about your club, society or event, and how you'd like to work with SportsHub.",
  },
  {
    value: "SUGGESTION",
    label: "Suggestion",
    placeholder:
      "What feature or improvement would make SportsHub better for you? Describe how you'd use it.",
  },
  {
    value: "ADMIN_ROLE",
    label: "Admin role for event organising",
    placeholder:
      "Which event are you organising, when is it, and which sports will it cover? Tell us your department and year too.",
  },
  {
    value: "COORDINATOR_HELP",
    label: "Coordinator help",
    placeholder:
      "Which sport do you coordinate, and what do you need help with — teams, matches, scoring, or something else?",
  },
  {
    value: "ACCOUNT",
    label: "Account issue",
    placeholder:
      "Describe the problem with your account. Please don't share your password — we will never ask for it.",
  },
  {
    value: "OTHER",
    label: "Other",
    placeholder: "Write your message here. The more detail, the better we can help.",
  },
] as const;

const MAX_MESSAGE = 1000;

export default function ContactPage() {
  const { toast, showToast, dismiss } = useToast();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [topic, setTopic] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const activeTopic = useMemo(
    () => TOPICS.find((t) => t.value === topic),
    [topic],
  );

  const validate = () => {
    const next: Record<string, string> = {};
    if (name.trim().length < 2) next.name = "Please enter your name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      next.email = "Please enter a valid email.";
    if (!topic) next.topic = "Please choose a topic.";
    if (message.trim().length < 20)
      next.message = "Please write at least 20 characters so we can help properly.";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (sending || !validate()) return;
    setSending(true);
    try {
      await sendContactMessage({
        name: name.trim(),
        email: email.trim(),
        topic,
        message: message.trim(),
      });
      showToast("success", "Message sent", "We'll get back to you soon.");
      setName("");
      setEmail("");
      setTopic("");
      setMessage("");
      setErrors({});
    } catch {
      showToast(
        "error",
        "Couldn't send message",
        "Please try again in a moment.",
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-[1140px] px-5 pb-20 pt-32 max-md:pt-28">
      <div className="grid items-center gap-10 lg:grid-cols-2">
        <div className="text-center lg:text-left">
          <h1 className="mt-2 font-display text-4xl font-extrabold tracking-tight text-ink max-md:text-3xl">
            Pick up the phone. <span className="text-primary">We're listening.</span>
          </h1>
          {/* <p className="mx-auto mt-3 max-w-[440px] text-secondary lg:mx-0">
            Bug, idea, collaboration, or want to organise an event on
            SportsHub — send us a message and we'll reply on your email.
          </p> */}
          <img
            src="/images/contact-phone-booth.webp"
            alt="SportsHub phone booth"
            className="mx-auto mt-6 hidden w-full max-w-[420px] lg:block"
            loading="lazy"
          />
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="rounded-[24px] border border-line bg-white p-6 shadow-card max-md:p-5"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="contact-name" className="label">Your name *</label>
              <input
                id="contact-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Samual Smith"
                autoComplete="name"
                className="input"
              />
              {errors.name && <p className="mt-1.5 text-xs font-semibold text-live">{errors.name}</p>}
            </div>
            <div>
              <label htmlFor="contact-email" className="label">Email *</label>
              <input
                id="contact-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                className="input"
              />
              {errors.email && <p className="mt-1.5 text-xs font-semibold text-live">{errors.email}</p>}
            </div>
          </div>

          <div className="mt-4">
            <label htmlFor="contact-topic" className="label">Topic *</label>
            <PremiumSelect
              id="contact-topic"
              value={topic}
              placeholder="What is this about?"
              options={TOPICS.map((t) => ({ value: t.value, label: t.label }))}
              onChange={(value) => {
                setTopic(value);
                if (errors.topic) setErrors((p) => ({ ...p, topic: "" }));
              }}
            />
            {errors.topic && <p className="mt-1.5 text-xs font-semibold text-live">{errors.topic}</p>}
          </div>

          <div className="mt-4">
            <div className="flex items-center justify-between">
              <label htmlFor="contact-message" className="label">Message *</label>
              <span className={`text-xs font-semibold ${message.length > MAX_MESSAGE ? "text-live" : "text-muted"}`}>
                {message.length}/{MAX_MESSAGE}
              </span>
            </div>
            <textarea
              id="contact-message"
              value={message}
              onChange={(e) => setMessage(e.target.value.slice(0, MAX_MESSAGE))}
              placeholder={
                activeTopic?.placeholder ??
                "Choose a topic above, then explain it here…"
              }
              rows={6}
              className="input resize-none leading-relaxed"
            />
            {errors.message && <p className="mt-1.5 text-xs font-semibold text-live">{errors.message}</p>}
          </div>

          <button
            type="submit"
            disabled={sending}
            className="btn btn-primary mt-6 w-full !py-3.5 disabled:cursor-not-allowed disabled:opacity-65"
          >
            {sending ? "Sending…" : "Send message"}
          </button>
          <p className="mt-3 text-center text-xs text-muted">
            We usually reply within 1–2 working days.
          </p>
        </form>
      </div>

      <Toast toast={toast} onDismiss={dismiss} />
    </main>
  );
}