import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { logout, syncUser } from "../store/slices/authSlice";
import DashboardNav from "../components/dashboard/DashboardNav";
import WorkspaceSwitch from "../components/auth/WorkspaceSwitch";

const input =
  "w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-[15px] text-ink outline-none transition focus:border-primary focus:ring-4 focus:ring-soft";
const label = "mb-1.5 block text-[13px] font-bold text-secondary";

export default function StudentProfilePage() {
  const { user } = useAppSelector((state) => state.auth);
  const dispatch = useAppDispatch();
  const navigate = useNavigate();

  // Backend profile API comes later; for now details save on this device.
  const storageKey = `sportshub-profile-${user?.id ?? "guest"}`;
  const [form, setForm] = useState(() => {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
    return {
      fullName: saved.fullName ?? user?.fullName ?? "",
      academicYear: saved.academicYear ?? user?.academicYear ?? "",
      department: saved.department ?? user?.department ?? "",
      gender: saved.gender ?? "",
      age: saved.age ?? "",
      rollNumber: saved.rollNumber ?? user?.rollNumber ?? "",
      phoneNumber: saved.phoneNumber ?? user?.phoneNumber ?? "",
    };
  });
  const [message, setMessage] = useState("");

  const set = (key: keyof typeof form) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
  ) => setForm((f) => ({ ...f, [key]: e.target.value }));

  function save(e: React.FormEvent) {
    e.preventDefault();
    localStorage.setItem(storageKey, JSON.stringify(form));
    if (user) {
      dispatch(syncUser({
        ...user,
        fullName: form.fullName.trim() || user.fullName,
        academicYear: form.academicYear || null,
        department: form.department.trim() || null,
        rollNumber: form.rollNumber.trim() || null,
        phoneNumber: form.phoneNumber.trim() || null,
      }));
    }
    setMessage("Profile saved on this device.");
  }

  function handleLogout() {
    dispatch(logout());
    navigate("/login");
  }

  const initials = (user?.fullName ?? "S")
    .split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="min-h-screen bg-paper pt-[86px] max-md:pt-0">
      <DashboardNav />
      <main className="mx-auto w-full max-w-[760px] px-[34px] pb-[60px] pt-[30px] max-md:px-4 max-md:pb-24 max-md:pt-5">
        <h1 className="font-display text-[30px] font-extrabold tracking-tight text-ink max-md:text-[25px]">
          Profile
        </h1>
        <p className="mt-1 text-secondary">
          Only your name is compulsory — fill the rest whenever you like.
        </p>

        <section className="mt-[22px] rounded-2xl border border-line bg-white p-[22px]">
          <div className="mb-5 flex items-center gap-3.5">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-soft font-display text-lg font-extrabold text-primary">
              {initials}
            </span>
            <div>
              <b className="block font-display text-lg text-ink">{user?.fullName}</b>
              <span className="text-sm text-secondary">{user?.email}</span>
            </div>
          </div>

          <form onSubmit={save} className="grid grid-cols-2 gap-4 max-md:grid-cols-1">
            <div className="col-span-2 max-md:col-span-1">
              <label className={label} htmlFor="fullName">Full name *</label>
              <input id="fullName" className={input} value={form.fullName} onChange={set("fullName")} required />
            </div>
            <div>
              <label className={label} htmlFor="academicYear">Year</label>
              <select id="academicYear" className={input} value={form.academicYear} onChange={set("academicYear")}>
                <option value="">Select year</option>
                {["1st Year", "2nd Year", "3rd Year", "4th Year"].map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={label} htmlFor="department">Branch</label>
              <input id="department" className={input} value={form.department} onChange={set("department")} placeholder="e.g. CSE" />
            </div>
            <div>
              <label className={label} htmlFor="gender">Gender</label>
              <select id="gender" className={input} value={form.gender} onChange={set("gender")}>
                <option value="">Select gender</option>
                {["Male", "Female", "Other"].map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={label} htmlFor="age">Age</label>
              <input id="age" type="number" min={10} max={80} className={input} value={form.age} onChange={set("age")} placeholder="e.g. 20" />
            </div>
            <div>
              <label className={label} htmlFor="rollNumber">College ID number</label>
              <input id="rollNumber" className={input} value={form.rollNumber} onChange={set("rollNumber")} placeholder="e.g. CSE-012" />
            </div>
            <div>
              <label className={label} htmlFor="phoneNumber">Mobile number</label>
              <input id="phoneNumber" type="tel" className={input} value={form.phoneNumber} onChange={set("phoneNumber")} placeholder="e.g. 9876543210" />
            </div>

            <div className="col-span-2 flex flex-wrap items-center gap-3 max-md:col-span-1">
              <button
                type="submit"
                className="rounded-full bg-primary px-6 py-2.5 font-bold text-white transition hover:bg-primary-hover"
              >
                Save profile
              </button>
              {message && <span className="text-sm font-semibold text-secondary">{message}</span>}
            </div>
          </form>
        </section>
        <WorkspaceSwitch currentRole="STUDENT" className="mt-12" />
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