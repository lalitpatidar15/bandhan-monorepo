"use client";

import { useMemo, useState } from "react";
import Button from "@/components/common/Button";
import StudentHeader from "@/components/common/StudentHeader";
import { PageHeader, StatCard } from "@bandhan/ui";
import { useGetCoursesQuery, useGetDashboardQuery } from "@/app/redux/services/courseApi";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Clock3,
  GraduationCap,
  Search,
  Sparkles,
  Star,
  Target,
  Trophy,
} from "lucide-react";

type CatalogCourse = {
  _id?: string;
  courseId?: string;
  title: string;
  thumbnail?: string;
  image?: string;
  instructor?: string | { fullName?: string };
  author?: string;
  totalReviews?: number;
  reviews?: number;
  price?: number;
  oldPrice?: number | string;
  duration?: string;
  totalDuration?: string;
  estimatedDuration?: string;
  category?: string;
  level?: string;
  description?: string;
  subtitle?: string;
  rating?: number;
  certificate?: boolean;
};

function isCatalogCourse(value: unknown): value is CatalogCourse {
  return Boolean(
    value &&
      typeof value === "object" &&
      "title" in value &&
      typeof value.title === "string",
  );
}

type ContinueCourse = {
  _id: string;
  title: string;
  thumbnail?: string;
  image?: string;
  currentLesson?: string;
  progress?: number;
};

function isContinueCourse(value: unknown): value is ContinueCourse {
  return Boolean(
    value &&
    typeof value === "object" &&
    "_id" in value &&
    typeof value._id === "string" &&
    "title" in value &&
    typeof value.title === "string",
  );
}

export default function CoursesPage() {
  const router = useRouter();
  const [activeCategory, setActiveCategory] = useState("All Topics");
  const [activeLevel, setActiveLevel] = useState("All Levels");
  const [search, setSearch] = useState("");
  const [levels] = useState<string[]>(["All Levels", "Beginner", "Intermediate", "Advanced"]);

  const { data: coursesData, isLoading, error, refetch } = useGetCoursesQuery({});
  const {
    data: dashboardData,
    isLoading: isDashboardLoading,
    error: dashboardError,
    refetch: refetchDashboard,
  } = useGetDashboardQuery(undefined);

  const dashStats = dashboardData?.data;
  const statsAvailable = !isDashboardLoading && !dashboardError && Boolean(dashStats);
  const totalCourses = statsAvailable ? dashStats?.totalCourses ?? 0 : "—";
  const inProgressCourses = statsAvailable ? dashStats?.inProgressCourses ?? 0 : "—";
  const completionRate = statsAvailable ? dashStats?.completionRate ?? 0 : "—";
  const completedCourses = statsAvailable ? dashStats?.completedCourses ?? 0 : "—";

  const coursePayload: unknown = Array.isArray(coursesData)
    ? coursesData
    : (coursesData?.data?.courses || coursesData?.courses || coursesData?.data || []);
  const courses: CatalogCourse[] = Array.isArray(coursePayload)
    ? coursePayload.filter(isCatalogCourse)
    : [];

  const normalizedCourses = courses.map((course) => ({
    ...course,
    image: course.thumbnail || course.image || undefined,
    instructorName:
      typeof course.instructor === "string"
        ? course.instructor
        : course.instructor?.fullName || "Unknown",
    courseId: course._id || course.courseId || "",
    reviews: course.totalReviews ?? course.reviews ?? 0,
    price: course.price ?? 0,
    oldPrice: course.oldPrice || "",
    duration: course.duration || course.totalDuration || course.estimatedDuration || "",
    category: course.category || "",
  }));
  const categoryPayload: unknown = coursesData?.data?.filters?.categories;
  const categories = useMemo(
    () => {
      const availableCategories = Array.isArray(categoryPayload)
        ? categoryPayload.filter(
            (category): category is string =>
              typeof category === "string" && Boolean(category.trim()),
          )
        : normalizedCourses.map((course) => course.category).filter(Boolean);

      return ["All Topics", ...new Set(availableCategories.sort())];
    },
    [categoryPayload, normalizedCourses],
  );

  const filteredCourses = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return normalizedCourses.filter((course) => {
      const matchesCategory =
        activeCategory === "All Topics" ||
        course.category?.toLowerCase() === activeCategory.toLowerCase();

      const matchesLevel =
        activeLevel === "All Levels" ||
        course.level?.toLowerCase() === activeLevel.toLowerCase();

      const matchesSearch =
        !normalizedSearch ||
        [course.title, course.author, course.instructorName, course.category, course.description, course.subtitle]
          .filter((value): value is string => typeof value === "string")
          .join(" ")
          .toLowerCase()
          .includes(normalizedSearch);

      return matchesCategory && matchesLevel && matchesSearch;
    });
  }, [activeCategory, activeLevel, search, normalizedCourses]);

  const continueCourse = Array.isArray(dashStats?.continueLearning)
    ? dashStats.continueLearning.find(
        (course: unknown): course is ContinueCourse =>
          isContinueCourse(course) && Number(course.progress) < 100,
      )
    : undefined;
  const continueProgress = continueCourse && Number.isFinite(Number(continueCourse.progress))
    ? Math.max(0, Math.min(100, Number(continueCourse.progress)))
    : null;

  // Loading state
  if (isLoading) {
    return (
      <main className="min-h-screen bg-[var(--bhn-bg)] text-[var(--bhn-text)]">
        <StudentHeader />
        <div className="bhn-spinner-center">
          <span className="bhn-spinner bhn-spinner-lg" />
        </div>
      </main>
    );
  }

  // Error state
  if (error) {
    return (
      <main className="min-h-screen bg-[var(--bhn-bg)] text-[var(--bhn-text)]">
        <StudentHeader />
        <div className="mx-auto max-w-7xl px-4 py-8 text-center">
          <p className="text-lg text-[var(--bhn-error-600)]">Failed to load courses. Please try again.</p>
          <Button className="mt-4" variant="outline" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[var(--bhn-bg)] text-[var(--bhn-text)]">
      <StudentHeader />

      <section className="mx-auto max-w-[1480px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        {/* PAGE HEADER */}
        <PageHeader
          title="Student Dashboard"
          subtitle="Build your skills with expert-led courses and clear learning progress."
          actions={
            <Button
              variant="outline"
              onClick={() => document.getElementById("recommended-courses")?.scrollIntoView({ behavior: "smooth" })}
            >
              Explore Courses
            </Button>
          }
        />

        {/* STATS */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 mb-6">
          <StatCard
            label="Courses enrolled"
            value={String(totalCourses)}
            icon={<BookOpen size={18} />}
            accent
          />
          <StatCard
            label="Courses in progress"
            value={String(inProgressCourses)}
            icon={<BookOpen size={18} />}
          />
          <StatCard
            label="Completion rate"
            value={completionRate === "—" ? "—" : `${completionRate}%`}
            icon={<Target size={18} />}
          />
          <StatCard
            label="Courses completed"
            value={String(completedCourses)}
            icon={<GraduationCap size={18} />}
          />
        </div>

        {/* HERO */}
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="rounded-2xl border border-[var(--bhn-border)] bg-[var(--bhn-surface)] p-6 sm:p-8 lg:p-10">
            <p className="flex items-center gap-2 text-sm font-semibold text-[var(--bhn-brand-700)]">
              <Sparkles size={17} />
              Personalized learning dashboard
            </p>
            <h1 className="mt-4 max-w-3xl text-3xl font-bold leading-tight tracking-[-0.025em] text-[var(--bhn-text)] sm:text-4xl">
              Build your next skill with courses that move you forward.
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-[var(--bhn-text-muted)] sm:text-base">
              Find a course, continue your enrolled learning, and manage your saved courses from one place.
            </p>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <Button
                onClick={() =>
                  document
                    .getElementById("recommended-courses")
                    ?.scrollIntoView({ behavior: "smooth" })
                }
                className="bhn-btn bhn-btn-primary"
                size="lg"
              >
                Explore Courses
              </Button>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {[
                [String(totalCourses), "Courses enrolled"],
                [String(inProgressCourses), "Courses in progress"],
                [completionRate === "—" ? "—" : `${completionRate}%`, "Completion rate"],
              ].map(([value, label]) => (
                <div key={label} className="border-l-2 border-[var(--bhn-brand-200)] pl-4">
                  <p className="text-2xl font-semibold text-[var(--bhn-text)]">{value}</p>
                  <p className="mt-1 text-xs uppercase tracking-[0.12em] text-[var(--bhn-text-muted)]">{label}</p>
                </div>
              ))}
            </div>
          </div>

          <aside id="continue-learning" className="rounded-2xl border border-[var(--bhn-border)] bg-[var(--bhn-surface)] p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold">Continue Learning</h2>
              <BookOpen className="text-[var(--bhn-brand-700)] dark:text-[var(--bhn-brand-400)]" size={22} />
            </div>
            {isDashboardLoading ? (
              <p className="mt-5 rounded-2xl bg-[var(--bhn-surface-2)] p-4 text-sm text-[var(--bhn-text-muted)]">
                Loading your learning activity…
              </p>
            ) : dashboardError ? (
              <div className="mt-5 rounded-2xl bg-[var(--bhn-surface-2)] p-4 text-center">
                <p className="text-sm text-[var(--bhn-text-muted)]">Your learning activity could not be loaded.</p>
                <Button onClick={() => refetchDashboard()} className="mt-4 w-full">
                  Retry
                </Button>
              </div>
            ) : continueCourse ? (
              <>
                <img
                  src={String(continueCourse.thumbnail || continueCourse.image || "/Container3.png")}
                  alt={continueCourse.title}
                  className="mt-5 h-40 w-full rounded-2xl object-cover"
                />
                <p className="mt-4 text-xs font-semibold uppercase tracking-[0.18em] text-[var(--bhn-brand-700)] dark:text-[var(--bhn-brand-400)]">
                  Continue learning
                </p>
                <h3 className="mt-2 text-lg font-semibold leading-6">{continueCourse.title}</h3>
                <p className="mt-2 text-sm text-[var(--bhn-text-muted)] dark:text-[var(--bhn-text-soft)]">
                  {continueCourse.currentLesson ? `Continue from: ${continueCourse.currentLesson}` : "Resume where you left off"}
                  {continueProgress !== null ? ` · ${continueProgress}% completed` : ""}
                </p>
                {continueProgress !== null && (
                  <div
                    className="mt-4 h-2 overflow-hidden rounded-full bg-[var(--bhn-border)] dark:bg-[var(--bhn-neutral-900)]"
                    role="progressbar"
                    aria-label={`${continueCourse.title} completion`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={continueProgress}
                  >
                    <div className="h-full rounded-full bg-[var(--bhn-brand-600)] dark:bg-[var(--bhn-brand-400)]" style={{ width: `${continueProgress}%` }} />
                  </div>
                )}
                <Button
                  onClick={() => router.push(`/student/course-player/${continueCourse._id}`)}
                  className="mt-5 w-full"
                >
                  Resume Course
                </Button>
              </>
            ) : (
              <div className="mt-5 rounded-2xl bg-[var(--bhn-surface-2)] dark:bg-[var(--bhn-neutral-900)] p-4 text-center">
                <p className="text-sm text-[var(--bhn-text-muted)] dark:text-[var(--bhn-text-soft)]">No courses to continue yet. Start exploring available courses!</p>
                <Button
                  onClick={() => document.getElementById("recommended-courses")?.scrollIntoView({ behavior: "smooth" })}
                  className="mt-4 w-full"
                >
                  Browse Courses
                </Button>
              </div>
            )}
          </aside>
        </div>

        {/* QUICK ACTIONS */}
        <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[
            { title: "My Courses", text: "Review your enrolled learning", icon: GraduationCap, href: "/student/mycourse" },
            { title: "Explore Courses", text: "Find a course to build your skills", icon: Target, href: "#recommended-courses" },
            { title: "Saved Courses", text: "Open courses on your wishlist", icon: Trophy, href: "/student/wishlist" },
          ].map((item) => {
            const Icon = item.icon;

            return (
              <button
                key={item.title}
                onClick={() =>
                  item.href.startsWith("#")
                    ? document.getElementById(item.href.slice(1))?.scrollIntoView({ behavior: "smooth" })
                    : router.push(item.href)
                }
                className="bhn-card bhn-card-hover p-5 text-left"
              >
                <div className="bhn-icon-tile">
                  <Icon size={21} />
                </div>
                <h3 className="mt-4 font-semibold">{item.title}</h3>
                <p className="mt-1 text-sm text-[var(--bhn-text-muted)]">{item.text}</p>
              </button>
            );
          })}
        </div>

        <section id="recommended-courses" className="mt-6 grid gap-4 xl:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="h-fit rounded-2xl border border-[var(--bhn-border)] bg-[var(--bhn-surface)] p-5 lg:sticky lg:top-24">
            <h3 className="text-lg font-bold">Filters</h3>
            <div className="mt-5 space-y-5">
              <div>
                <p className="mb-3 text-sm font-semibold">Category</p>
                {categories.map((cat) => (
                  <label key={cat} className="mb-3 flex cursor-pointer items-center gap-3 text-sm">
                    <input
                      type="radio"
                      name="category"
                      checked={activeCategory === cat}
                      onChange={() => setActiveCategory(cat)}
                      className="accent-[var(--bhn-brand-600)]"
                    />
                    {cat}
                  </label>
                ))}
              </div>

              <div>
                <p className="mb-3 text-sm font-semibold">Level</p>
                {levels.map((level) => (
                  <label key={level} className="mb-3 flex cursor-pointer items-center gap-3 text-sm">
                    <input
                      type="radio"
                      name="level"
                      checked={activeLevel === level}
                      onChange={() => setActiveLevel(level)}
                      className="accent-[var(--bhn-brand-600)]"
                    />
                    {level}
                  </label>
                ))}
              </div>

            </div>
          </aside>

          <div className="min-w-0">
            <div className="rounded-3xl border border-[var(--bhn-border)] dark:border-[var(--bhn-border)] bg-[var(--bhn-surface)] p-4 shadow-sm">
              <label className="relative block">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--bhn-text-soft)] dark:text-[var(--bhn-text-soft)]" size={18} />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search courses, mentors, topics..."
                  className="h-12 w-full rounded-2xl border border-[var(--bhn-border)] dark:border-[var(--bhn-border)] bg-[var(--bhn-surface-2)] dark:bg-[var(--bhn-neutral-900)] pl-11 pr-4 outline-none focus:border-[var(--bhn-brand-500)]"
                />
              </label>

              <div className="mt-4 flex flex-wrap gap-3">
                {categories.map((item) => (
                  <button
                    key={item}
                    onClick={() => setActiveCategory(item)}
                    className={`rounded-full px-4 py-2 text-sm font-medium transition ${activeCategory === item
                        ? "bg-[var(--bhn-brand-600)] dark:bg-[var(--bhn-brand-400)] text-white shadow-sm"
                        : "bg-[var(--bhn-surface-3)] dark:bg-[var(--bhn-neutral-900)] text-[var(--bhn-text-soft)] dark:text-[var(--bhn-text-soft)] hover:bg-[var(--bhn-border)] dark:hover:bg-[var(--bhn-neutral-900)]"
                      }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
            
            <div className="mt-5 grid gap-5 md:grid-cols-2">
              
              {filteredCourses.map((course, idx) => (
                <article
                  key={course?.courseId || course?._id || idx}
                  className="bhn-card bhn-card-hover overflow-hidden"
                >
                  {course.image ? (
                    <img src={course.image} alt={course.title} className="h-52 w-full object-cover" />
                  ) : (
                    <div className="flex h-52 w-full items-center justify-center bg-[var(--bhn-surface-3)] text-sm text-[var(--bhn-text-soft)]">
                      No image available
                    </div>
                  )}
                  <div className="p-5">
                    <span className="bhn-badge bhn-badge-brand uppercase">
                      {course.category || "Course"}
                    </span>
                    <h3 className="mt-2 min-h-[52px] text-lg font-semibold leading-6">{course.title}</h3>
                    <p className="mt-2 text-sm text-[var(--bhn-text-muted)]">{course.instructorName}</p>
                    <div className="mt-4 flex flex-wrap items-center gap-4 text-sm text-[var(--bhn-text-muted)]">
                      <span className="flex items-center gap-1">
                        <Star size={15} className="fill-[var(--bhn-warning-500)] text-[var(--bhn-warning-500)]" />
                        {Number.isFinite(Number(course.rating)) && Number(course.rating) > 0
                          ? Number(course.rating).toFixed(1)
                          : "New course"}
                        {" "}
                        ({course.reviews ? `${course.reviews} reviews` : "No reviews yet"})
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock3 size={15} />
                        {course.duration || "Duration not listed"}
                      </span>
                      {course.certificate && (
                        <span className="flex items-center gap-1">
                          <BookOpen size={15} />
                          Certificate included
                        </span>
                      )}
                    </div>
                    <div className="mt-5 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-xl font-bold text-[var(--bhn-brand-600)]">₹{Number(course.price || 0).toLocaleString("en-IN")}</p>
                        {course.oldPrice && (
                          <p className="text-xs text-[var(--bhn-text-soft)] line-through">{course.oldPrice}</p>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          onClick={() => router.push(`/student/view_details/${course.courseId}`)}
                        >
                         View Details
                        </Button>
                        <Button onClick={() => router.push(`/student/enroll/${course.courseId}`)}>
                          Enroll
                        </Button>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>


            {filteredCourses.length === 0 && (
              <div className="bhn-empty bg-[var(--bhn-surface)] border border-[var(--bhn-border)] rounded-[var(--bhn-radius-lg)] mt-5">
                <GraduationCap size={36} />
                <h3 className="bhn-empty-title">No courses found</h3>
                <p className="bhn-empty-desc">Try another search term or category.</p>
              </div>
            )}
          </div>
        </section>
      </section>
    </main>
  );
}
