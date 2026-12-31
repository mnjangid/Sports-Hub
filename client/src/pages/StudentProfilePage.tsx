import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { logout, syncUser } from "../store/slices/authSlice";
import DashboardNav from "../components/dashboard/DashboardNav";
import WorkspaceSwitch from "../components/auth/WorkspaceSwitch";
import PremiumSelect from "../components/UI/PremiumSelect";

const input =
  "w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-[15px] text-ink outline-none transition focus:border-primary focus:ring-4 focus:ring-soft";
const label = "mb-1.5 block text-[13px] font-bold text-secondary";
const hint = "mt-1.5 text-[12.5px] text-muted";

const YEARS = ["1st Year", "2nd Year", "3rd Year", "4th Year"].map((y) => ({
  value: y,
  label: y,
}));
const BRANCHES = ["CSE", "ECE", "EE", "ME", "CE", "IT", "Other"].map((b) => ({
  value: b,
  label: b,
}));
const GENDERS = ["Male", "Female", "Other"].map((g) => ({
  value: g,
  label: g,
}));

export default function StudentProfilePage() {
  const { user } = useAppSelector((state) => state.auth);
  const dispatch = useAppDispatch();
  const navigate = useNavigate();

  const storageKey = `sportshub-profile-${user?.id ?? "guest"}`;
  const [form, setForm] = useState(() => {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
    return {
      fullName: saved.fullName ?? user?.fullName ?? "",
      gender: saved.gender ?? "",
      age: saved.age ?? "",
      academicYear: saved.academicYear ?? user?.academicYear ?? "",
      department: saved.department ?? user?.department ?? "",
      rollNumber: saved.rollNumber ?? user?.rollNumber ?? "",
      phoneNumber: saved.phoneNumber ?? user?.phoneNumber ?? "",
    };
  });
  const [message, setMessage] = useState("");

  const setField = (key: keyof typeof form, value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  const completion = useMemo(() => {
    const values = [
      form.fullName,
      form.gender,
      form.age,
      form.department,
      form.academicYear,
      form.rollNumber,
      form.phoneNumber,
    ];
    const filled = values.filter((v) => String(v).trim() !== "").length;
    return Math.round((filled / values.length) * 100);
  }, [form]);

  function save(e: React.FormEvent) {
    e.preventDefault();
    localStorage.setItem(storageKey, JSON.stringify(form));
    if (user) {
      dispatch(
        syncUser({
          ...user,
          fullName: form.fullName.trim() || user.fullName,
          academicYear: form.academicYear || null,
          department: form.department || null,
          rollNumber: form.rollNumber.trim() || null,
          phoneNumber: form.phoneNumber.trim() || null,
        }),
      );
    }
    setMessage("Profile saved on this device.");
  }

  function handleLogout() {
    dispatch(logout());
    navigate("/login");
  }

  const initials = (user?.fullName ?? "S")
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="min-h-screen bg-paper pt-[86px] max-md:pt-0">
      <DashboardNav />
      <main className="mx-auto w-full max-w-[860px] px-[34px] pb-[60px] pt-[30px] max-md:px-4 max-md:pb-24 max-md:pt-5">
        <p className="mb-4   px-4 py-3 text-[13.5px] font-bold text-live">
          ⚠ Fill this responsibly — your details can be cross-checked by the
          university authority.
        </p>

        <section className="overflow-hidden rounded-[20px] border border-line bg-white">
          <div className="h-[72px] " />
          <div className="flex flex-wrap items-end justify-between gap-4 px-6 pb-6 max-md:px-5">
            <div className="-mt-10 flex items-end gap-4">
              <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full border-4 border-white bg-soft font-display text-2xl font-extrabold text-primary">
                {initials}
              </span>
              <div className="pb-1">
                <h1 className="font-display text-[24px] font-extrabold leading-tight tracking-tight text-ink">
                  {form.fullName || user?.fullName}
                </h1>
                <p className="text-sm text-secondary">{user?.email}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {(user?.roles ?? ["STUDENT"]).map((role) => (
                    <span
                      key={role}
                      className="rounded-full bg-soft px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide text-primary"
                    >
                      {role.replace("_", " ")}
                    </span>
                  ))}
                  {form.department && (
                    <span className="rounded-full bg-subtle px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide text-secondary">
                      {form.department}
                      {form.academicYear ? ` · ${form.academicYear}` : ""}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <div className="min-w-[160px] pb-1">
              <div className="flex items-center justify-between text-[12.5px] font-bold">
                <span className="text-secondary">Profile complete</span>
                <span className="text-primary">{completion}%</span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-progress-track">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-500"
                  style={{ width: `${completion}%` }}
                />
              </div>
            </div>
          </div>
        </section>

        <form onSubmit={save} className="mt-5 space-y-5">
          <section className="rounded-[20px] border border-line bg-white p-6 max-md:p-5">
            <h2 className="font-display text-[17px] font-extrabold text-ink">
              Personal details
            </h2>
            <p className="mt-0.5 text-sm text-secondary">
              How your name appears on teams and scorecards.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-4 max-md:grid-cols-1">
              <div>
                <label className={label} htmlFor="fullName">
                  Full name *
                </label>
                <input
                  id="fullName"
                  className={input}
                  value={form.fullName}
                  onChange={(e) => setField("fullName", e.target.value)}
                  required
                />
              </div>
              <div>
                <label className={label} htmlFor="email">
                  Email
                </label>
                <input
                  id="email"
                  className={`${input} bg-subtle text-muted`}
                  value={user?.email ?? ""}
                  disabled
                />
                <p className={hint}>Your login email can't be changed here.</p>
              </div>
              <div>
                <label className={label}>Gender</label>
                <PremiumSelect
                  id="gender"
                  value={form.gender}
                  placeholder="Select gender"
                  options={GENDERS}
                  onChange={(v) => setField("gender", v)}
                />
              </div>
              <div>
                <label className={label} htmlFor="age">
                  Age
                </label>
                <input
                  id="age"
                  type="number"
                  min={10}
                  max={80}
                  className={input}
                  value={form.age}
                  onChange={(e) => setField("age", e.target.value)}
                  placeholder="e.g. 20"
                />
              </div>
            </div>
          </section>

          <section className="rounded-[20px] border border-line bg-white p-6 max-md:p-5">
            <h2 className="font-display text-[17px] font-extrabold text-ink">
              Academic details
            </h2>
            <p className="mt-0.5 text-sm text-secondary">
              Used to place you in the right teams and tournaments.
            </p>
            <div className="mt-5 grid grid-cols-3 gap-4 max-md:grid-cols-1">
              <div>
                <label className={label}>Branch</label>
                <PremiumSelect
                  id="department"
                  value={form.department}
                  placeholder="Select branch"
                  options={BRANCHES}
                  onChange={(v) => setField("department", v)}
                />
              </div>
              <div>
                <label className={label}>Year</label>
                <PremiumSelect
                  id="academicYear"
                  value={form.academicYear}
                  placeholder="Select year"
                  options={YEARS}
                  onChange={(v) => setField("academicYear", v)}
                />
              </div>
              <div>
                <label className={label} htmlFor="rollNumber">
                  College ID number
                </label>
                <input
                  id="rollNumber"
                  className={input}
                  value={form.rollNumber}
                  onChange={(e) => setField("rollNumber", e.target.value)}
                  placeholder="e.g. CSE-012"
                />
              </div>
            </div>
          </section>

          <section className="rounded-[20px] border border-line bg-white p-6 max-md:p-5">
            <h2 className="font-display text-[17px] font-extrabold text-ink">
              Contact
            </h2>
            <p className="mt-0.5 text-sm text-secondary">
              Never shown on public player pages.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-4 max-md:grid-cols-1">
              <div>
                <label className={label} htmlFor="phoneNumber">
                  Mobile number
                </label>
                <input
                  id="phoneNumber"
                  type="tel"
                  className={input}
                  value={form.phoneNumber}
                  onChange={(e) => setField("phoneNumber", e.target.value)}
                  placeholder="e.g. 9876543210"
                />
              </div>
            </div>
          </section>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              className="rounded-full bg-primary px-7 py-3 font-bold text-white transition hover:bg-primary-hover"
            >
              Save profile
            </button>
            {message && (
              <span className="text-sm font-semibold text-secondary">
                {message}
              </span>
            )}
          </div>
        </form>

        <WorkspaceSwitch currentRole="STUDENT" className="mt-10" />
        <button
          type="button"
          onClick={handleLogout}
          className="mt-3.5 w-full rounded-2xl border border-line bg-white py-3.5 font-bold text-live transition hover:bg-subtle"
        >
          Log out
        </button>
      </main>
    </div>
  );
}