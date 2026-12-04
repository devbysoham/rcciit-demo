import { useState, type ReactNode } from "react";

type IconName =
  | "book"
  | "calendar"
  | "check"
  | "chevron"
  | "clock"
  | "grid"
  | "help"
  | "logout"
  | "play"
  | "search"
  | "settings"
  | "users";

function Icon({ name, className = "size-5" }: { name: IconName; className?: string }) {
  const paths: Record<IconName, ReactNode> = {
    grid: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="2" />
        <rect x="14" y="3" width="7" height="7" rx="2" />
        <rect x="3" y="14" width="7" height="7" rx="2" />
        <rect x="14" y="14" width="7" height="7" rx="2" />
      </>
    ),
    book: (
      <>
        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
        <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
      </>
    ),
    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M16 3v4M8 3v4M3 11h18" />
      </>
    ),
    users: (
      <>
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
      </>
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6h.08A1.65 1.65 0 0 0 10 3.09V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9v.08A1.65 1.65 0 0 0 20.91 10H21a2 2 0 1 1 0 4h-.09A1.65 1.65 0 0 0 19.4 15Z" />
      </>
    ),
    help: (
      <>
        <circle cx="12" cy="12" r="10" />
        <path d="M9.1 9a3 3 0 1 1 5.83 1c0 2-3 2-3 4M12 18h.01" />
      </>
    ),
    logout: (
      <>
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
      </>
    ),
    search: (
      <>
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.35-4.35" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    play: <polygon points="8 5 19 12 8 19 8 5" />,
    chevron: <path d="m9 18 6-6-6-6" />,
    check: <path d="m5 12 4 4L19 6" />,
  };

  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

const navItems: { label: string; icon: IconName }[] = [
  { label: "Overview", icon: "grid" },
  { label: "My Courses", icon: "book" },
  { label: "Schedule", icon: "calendar" },
  { label: "Community", icon: "users" },
];

const courses = [
  {
    title: "UX Design Fundamentals",
    category: "Design",
    progress: 72,
    lessons: "18 of 25 lessons",
    color: "bg-[#6557d9]",
    initials: "UX",
    text: "text-violet-100",
  },
  {
    title: "Introduction to Psychology",
    category: "Psychology",
    progress: 45,
    lessons: "9 of 20 lessons",
    color: "bg-[#f0a85f]",
    initials: "PSY",
    text: "text-orange-50",
  },
  {
    title: "Business Analytics",
    category: "Business",
    progress: 28,
    lessons: "7 of 24 lessons",
    color: "bg-[#3ca291]",
    initials: "BA",
    text: "text-emerald-50",
  },
];

const lessons = [
  {
    date: "18",
    month: "MAR",
    title: "User Research Methods",
    course: "UX Design Fundamentals",
    time: "10:00 AM",
    color: "bg-violet-100 text-violet-700",
  },
  {
    date: "19",
    month: "MAR",
    title: "Cognitive Development",
    course: "Introduction to Psychology",
    time: "1:30 PM",
    color: "bg-orange-100 text-orange-700",
  },
  {
    date: "21",
    month: "MAR",
    title: "Data Visualization",
    course: "Business Analytics",
    time: "9:00 AM",
    color: "bg-emerald-100 text-emerald-700",
  },
];

export default function App() {
  const [activeNav, setActiveNav] = useState("Overview");
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");

  const showNotice = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 2200);
  };

  return (
    <div className="min-h-screen bg-[#f6f7fb] text-[#20202c]">
      {notice && (
        <div className="fixed right-5 top-5 z-50 rounded-xl bg-[#20202c] px-4 py-3 text-sm font-medium text-white shadow-xl">
          {notice}
        </div>
      )}

      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col border-r border-slate-200 bg-white px-5 py-7 lg:flex">
        <div className="flex items-center gap-3 px-2">
          <div className="grid size-10 place-items-center rounded-xl bg-[#6557d9] text-white">
            <Icon name="book" className="size-5" />
          </div>
          <span className="text-xl font-extrabold tracking-tight">Learnly</span>
        </div>
        <nav className="mt-11 space-y-2">
          {navItems.map((item) => (
            <button
              key={item.label}
              onClick={() => setActiveNav(item.label)}
              className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition ${activeNav === item.label ? "bg-[#efedff] text-[#6557d9]" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"}`}
            >
              <Icon name={item.icon} />
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
        <div className="mt-auto space-y-1 border-t border-slate-100 pt-5">
          <button className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-slate-500 hover:bg-slate-50">
            <Icon name="settings" />
            Settings
          </button>
          <button className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-slate-500 hover:bg-slate-50">
            <Icon name="help" />
            Help Center
          </button>
          <button
            onClick={() => showNotice("You are safely signed in.")}
            className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-slate-500 hover:bg-slate-50"
          >
            <Icon name="logout" />
            Log out
          </button>
        </div>
      </aside>

      <main className="lg:ml-64">
        <header className="sticky top-0 z-10 flex h-20 items-center justify-between border-b border-slate-200/80 bg-white/90 px-5 backdrop-blur md:px-9">
          <div className="flex items-center gap-3 lg:hidden">
            <div className="grid size-9 place-items-center rounded-xl bg-[#6557d9] text-white">
              <Icon name="book" className="size-4" />
            </div>
            <span className="font-extrabold">Learnly</span>
          </div>
          <div className="relative hidden w-full max-w-md sm:block">
            <Icon
              name="search"
              className="absolute left-4 top-1/2 size-4 -translate-y-1/2 text-slate-400"
            />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-[#f8f9fc] py-2.5 pl-11 pr-4 text-sm outline-none transition focus:border-[#6557d9] focus:ring-2 focus:ring-violet-100"
              placeholder="Search your courses..."
            />
          </div>
          <button
            onClick={() => showNotice("Profile menu opened")}
            className="flex items-center gap-3 rounded-xl p-1.5 transition hover:bg-slate-50"
          >
            <div className="grid size-10 place-items-center rounded-full bg-[#e8c7ad] text-sm font-bold text-[#6b4430]">
              AM
            </div>
            <div className="hidden text-left sm:block">
              <p className="text-sm font-bold">Alex Morgan</p>
              <p className="text-xs text-slate-400">Student</p>
            </div>
            <Icon name="chevron" className="hidden size-4 rotate-90 text-slate-400 sm:block" />
          </button>
        </header>

        <div className="mx-auto max-w-[1440px] px-5 py-8 md:px-9 md:py-10">
          <section className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <p className="mb-1 text-sm font-semibold text-[#6557d9]">TUESDAY, MARCH 18</p>
              <h1 className="text-3xl font-extrabold tracking-tight md:text-4xl">
                Good morning, Alex
              </h1>
              <p className="mt-2 text-slate-500">
                Ready to continue learning? You’re making great progress.
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-semibold shadow-sm ring-1 ring-slate-200">
              <Icon name="clock" className="size-5 text-[#6557d9]" />
              <span>12.5 hours</span>
              <span className="text-slate-400">this week</span>
            </div>
          </section>

          <section className="mt-8 grid gap-4 sm:grid-cols-3">
            {[
              ["3", "Courses in progress", "book"],
              ["12", "Completed lessons", "check"],
              ["8 days", "Current learning streak", "clock"],
            ].map(([value, label, icon]) => (
              <div
                key={label}
                className="flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_12px_rgba(27,27,45,0.03)]"
              >
                <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#efedff] text-[#6557d9]">
                  <Icon name={icon as IconName} />
                </div>
                <div>
                  <p className="text-2xl font-extrabold">{value}</p>
                  <p className="text-sm text-slate-500">{label}</p>
                </div>
              </div>
            ))}
          </section>

          <div className="mt-9 grid gap-8 xl:grid-cols-[1fr_380px]">
            <section>
              <div className="mb-5 flex items-center justify-between">
                <h2 className="text-xl font-extrabold">Continue learning</h2>
                <button
                  onClick={() => setActiveNav("My Courses")}
                  className="text-sm font-bold text-[#6557d9] hover:underline"
                >
                  View all courses
                </button>
              </div>
              <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
                {courses
                  .filter((course) => course.title.toLowerCase().includes(query.toLowerCase()))
                  .map((course) => (
                    <article
                      key={course.title}
                      className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_4px_18px_rgba(30,30,60,0.04)] transition hover:-translate-y-0.5 hover:shadow-lg"
                    >
                      <div className={`relative h-32 ${course.color} p-5`}>
                        <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-bold text-white">
                          {course.category}
                        </span>
                        <span
                          className={`absolute bottom-3 right-5 text-4xl font-black tracking-tighter opacity-30 ${course.text}`}
                        >
                          {course.initials}
                        </span>
                      </div>
                      <div className="p-5">
                        <h3 className="min-h-12 font-extrabold leading-snug">{course.title}</h3>
                        <div className="mt-4 flex justify-between text-xs font-medium text-slate-500">
                          <span>{course.lessons}</span>
                          <span>{course.progress}%</span>
                        </div>
                        <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-[#6557d9]"
                            style={{ width: `${course.progress}%` }}
                          />
                        </div>
                        <button
                          onClick={() => showNotice(`Opening ${course.title}`)}
                          className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 py-2.5 text-sm font-bold transition hover:border-[#6557d9] hover:bg-[#efedff] hover:text-[#6557d9]"
                        >
                          <Icon name="play" className="size-4 fill-current" />
                          Continue course
                        </button>
                      </div>
                    </article>
                  ))}
              </div>
              {query &&
                !courses.some((course) =>
                  course.title.toLowerCase().includes(query.toLowerCase()),
                ) && (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
                    No courses found for “{query}”.
                  </div>
                )}
            </section>

            <aside>
              <div className="mb-5 flex items-center justify-between">
                <h2 className="text-xl font-extrabold">Upcoming</h2>
                <button
                  onClick={() => setActiveNav("Schedule")}
                  className="text-sm font-bold text-[#6557d9] hover:underline"
                >
                  View calendar
                </button>
              </div>
              <div className="rounded-2xl border border-slate-200/80 bg-white p-3 shadow-[0_4px_18px_rgba(30,30,60,0.04)]">
                {lessons.map((lesson, index) => (
                  <button
                    key={lesson.title}
                    onClick={() => showNotice(`Lesson: ${lesson.title}`)}
                    className={`flex w-full items-center gap-4 rounded-xl p-3 text-left transition hover:bg-slate-50 ${index < lessons.length - 1 ? "border-b border-slate-100" : ""}`}
                  >
                    <div
                      className={`grid size-14 shrink-0 place-items-center rounded-xl ${lesson.color}`}
                    >
                      <div className="text-center">
                        <p className="text-lg font-extrabold leading-none">{lesson.date}</p>
                        <p className="mt-1 text-[9px] font-extrabold tracking-widest">
                          {lesson.month}
                        </p>
                      </div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-extrabold">{lesson.title}</p>
                      <p className="mt-1 truncate text-xs text-slate-500">{lesson.course}</p>
                      <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-slate-400">
                        <Icon name="clock" className="size-3" />
                        {lesson.time}
                      </p>
                    </div>
                    <Icon name="chevron" className="size-4 shrink-0 text-slate-300" />
                  </button>
                ))}
              </div>
              <div className="mt-5 overflow-hidden rounded-2xl bg-[#27243f] p-6 text-white">
                <div className="mb-5 grid size-10 place-items-center rounded-xl bg-white/10">
                  <Icon name="users" />
                </div>
                <h3 className="font-extrabold">Join the community</h3>
                <p className="mt-2 text-sm leading-6 text-slate-300">
                  Connect with other students, ask questions, and share what you’ve learned.
                </p>
                <button
                  onClick={() => setActiveNav("Community")}
                  className="mt-5 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-[#27243f] hover:bg-violet-100"
                >
                  Explore community
                </button>
              </div>
            </aside>
          </div>
        </div>

        <nav className="fixed inset-x-0 bottom-0 z-30 flex justify-around border-t border-slate-200 bg-white px-2 py-2 lg:hidden">
          {navItems.map((item) => (
            <button
              key={item.label}
              onClick={() => setActiveNav(item.label)}
              className={`flex flex-col items-center gap-1 px-3 py-1 text-[10px] font-bold ${activeNav === item.label ? "text-[#6557d9]" : "text-slate-400"}`}
            >
              <Icon name={item.icon} className="size-5" />
              {item.label}
            </button>
          ))}
        </nav>
      </main>
    </div>
  );
}
