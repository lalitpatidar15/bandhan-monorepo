"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CareersHeader } from "@/components/CareersHeader";
import { JobCard } from "./JobCard";
import { FilterSidebar } from "./FilterSidebar";
import { Button, EmptyState, Spinner } from "@bandhan/ui";
import { ArrowUpRight, BriefcaseBusiness, Building2, Filter, MapPin, SearchX } from "lucide-react";
import { useLazyGetJobsQuery } from "../app/Jobseeker/redux/services/JobsApi";

type SortOption =
    | "most-relevant"
    | "newest-first"
    | "oldest-first"
    | "salary-high"
    | "salary-low"
    | "a-z"
    | "z-a";
type RemoteFilterValue = "all" | "remote" | "onsite";

type ApiJob = Record<string, unknown>;
const DEFAULT_SALARY = 0;
const PAGE_SIZE = 4;
const API_PAGE_SIZE = 12;

function getJobsFromResponse(response: unknown): ApiJob[] {
    if (!response || typeof response !== "object") {
        return [];
    }

    const record = response as Record<string, unknown>;
    if (Array.isArray(record.jobs)) {
        return record.jobs.filter((job): job is ApiJob => Boolean(job && typeof job === "object"));
    }

    if (record.data && typeof record.data === "object") {
        const nested = record.data as Record<string, unknown>;
        if (Array.isArray(nested.jobs)) {
            return nested.jobs.filter((job): job is ApiJob => Boolean(job && typeof job === "object"));
        }
    }

    return [];
}

function getTotalJobsFromResponse(response: unknown) {
    if (!response || typeof response !== "object") {
        return undefined;
    }

    const record = response as Record<string, unknown>;
    if (typeof record.totalJobs === "number") {
        return record.totalJobs;
    }

    if (record.data && typeof record.data === "object") {
        const nested = record.data as Record<string, unknown>;
        if (typeof nested.totalJobs === "number") {
            return nested.totalJobs;
        }
    }

    return undefined;
}

function formatSalaryText(job: ApiJob) {
    if (typeof job.salary === "string") {
        return job.salary;
    }
    if (typeof job.salary === "number") {
        return `₹${job.salary}`;
    }

    const salaryMin = typeof job.salaryMin === "number" ? job.salaryMin : typeof job.salaryMin === "string" ? Number(job.salaryMin) : undefined;
    if (typeof salaryMin !== "number" || Number.isNaN(salaryMin)) {
        return "Salary not disclosed";
    }

    const salaryMax = typeof job.salaryMax === "number" ? job.salaryMax : typeof job.salaryMax === "string" ? Number(job.salaryMax) : undefined;
    if (typeof salaryMax === "number" && !Number.isNaN(salaryMax)) {
        return `₹${salaryMin} - ₹${salaryMax}`;
    }

    return `₹${salaryMin}`;
}

function getSalaryMinValue(job: ApiJob) {
    if (typeof job.salaryMin === "number") {
        return job.salaryMin;
    }

    if (typeof job.salaryMin === "string") {
        const parsed = Number(job.salaryMin);
        return Number.isNaN(parsed) ? undefined : parsed;
    }

    return undefined;
}

export function JobListingPage() {
    const [fetchJobs, { currentData, isLoading, isFetching, isError, error, originalArgs }] = useLazyGetJobsQuery();
    const [loadedJobs, setLoadedJobs] = useState<ApiJob[]>([]);
    const [totalAvailable, setTotalAvailable] = useState(0);
    const [requestedPage, setRequestedPage] = useState(1);
    const loadedPage = useRef(0);

    const [searchKeyword, setSearchKeyword] = useState("");
    const [searchLocation, setSearchLocation] = useState("");
    const [selectedJobTypes, setSelectedJobTypes] = useState<string[]>([]);
    const [selectedExperience, setSelectedExperience] = useState("");
    const [selectedSalary, setSelectedSalary] = useState(DEFAULT_SALARY);
    const [remoteFilter, setRemoteFilter] = useState<RemoteFilterValue>("all");
    const [visibleJobs, setVisibleJobs] = useState(PAGE_SIZE);
    const [sortBy, setSortBy] = useState<SortOption>("most-relevant");
    const [selectedJobId, setSelectedJobId] = useState("");
    const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

    useEffect(() => {
        void fetchJobs({ page: 1, limit: API_PAGE_SIZE });
    }, [fetchJobs]);

    useEffect(() => {
        if (!currentData) return;
        const pageJobs = getJobsFromResponse(currentData);
        const page = originalArgs?.page ?? 1;
        loadedPage.current = page;
        // This effect synchronizes newly fetched API pages into the accumulated list.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setLoadedJobs((current) => {
            if (page === 1) return pageJobs;
            const existingIds = new Set(current.map((job) => String(job._id ?? job.id ?? job.jobId ?? "")));
            return [
                ...current,
                ...pageJobs.filter((job) => !existingIds.has(String(job._id ?? job.id ?? job.jobId ?? ""))),
            ];
        });
        setTotalAvailable(getTotalJobsFromResponse(currentData) ?? pageJobs.length);
    }, [currentData, originalArgs]);

    // Map API items to UI-friendly shape
    const jobs = useMemo(() => {
        return loadedJobs.map((job: ApiJob, index: number) => {
            const recruiter = typeof job.recruiterId === "object" && job.recruiterId !== null ? (job.recruiterId as ApiJob) : undefined;
            const companyName = typeof job.companyName === "string" ? job.companyName : typeof recruiter?.companyName === "string" ? recruiter.companyName : "Unknown Company";
            const companyLogo = typeof recruiter?.companyLogo === "string" ? recruiter.companyLogo : typeof job.companyLogo === "string" ? job.companyLogo : undefined;
            const location = typeof job.location === "string" ? job.location : "Remote";
            const title = typeof job.title === "string" ? job.title : typeof job.jobTitle === "string" ? job.jobTitle : "Untitled Role";
            const details = typeof job.jobDescription === "string" ? job.jobDescription : typeof job.description === "string" ? job.description : typeof job.aboutRole === "string" ? job.aboutRole : "No description provided.";
            const jobType = typeof job.jobType === "string" ? job.jobType : typeof job.employmentType === "string" ? job.employmentType : "Full-time";
            const badgeText = jobType.toUpperCase();
            const salaryText = formatSalaryText(job);
            const salaryMinValue = getSalaryMinValue(job);
            const salaryInLakhs = typeof salaryMinValue === "number" ? salaryMinValue / 100000 : undefined;
            const jobId = typeof job.jobId === "string" ? job.jobId : typeof job.id === "string" ? job.id : typeof job._id === "string" ? job._id : typeof job.jobId === "number" ? String(job.jobId) : "";

            return {
                title,
                company: companyName,
                location,
                salary: salaryText,
                badgeText,
                tags: [(Boolean(job.remoteAvailable) ? "Remote" : "On-site")].filter(Boolean),
                details,
                href: jobId ? `/Jobseeker/job-detail?jobId=${encodeURIComponent(jobId)}` : "/Jobseeker/job-detail",
                jobId,
                isSaved: Boolean(job.isSaved || job.saved),
                companyLogo,
                experienceLevel: typeof job.experienceLevel === "string" ? job.experienceLevel : undefined,
                remoteAvailable: Boolean(job.remoteAvailable),
                jobType,
                salaryInLakhs,
                sortIndex: index,
            };
        });
    }, [loadedJobs]);

    // Filters + sorting are preserved (same as before)
    const filteredJobs = useMemo(() => {
        const keyword = searchKeyword.trim().toLowerCase();
        const location = searchLocation.trim().toLowerCase();

        const baseJobs = jobs.filter((job) => {
            const keywordMatch = !keyword || job.title.toLowerCase().includes(keyword) || job.company.toLowerCase().includes(keyword);
            const locationMatch = !location || job.location.toLowerCase().includes(location);
            const normalizedJobType = (job.jobType || "Full-time").toLowerCase();
            const jobTypeMatch = selectedJobTypes.length === 0 || selectedJobTypes.some((type) => type.toLowerCase() === normalizedJobType);
            const experienceMatch = !selectedExperience || job.experienceLevel === selectedExperience;
            const salaryMatch = typeof job.salaryInLakhs === "number" ? job.salaryInLakhs >= selectedSalary : true;
            const remoteMatch = remoteFilter === "all" || (remoteFilter === "remote" ? job.remoteAvailable : !job.remoteAvailable);

            return keywordMatch && locationMatch && jobTypeMatch && experienceMatch && salaryMatch && remoteMatch;
        });

        const sortedJobs = [...baseJobs];

        sortedJobs.sort((left, right) => {
            switch (sortBy) {
                case "newest-first":
                    return right.sortIndex - left.sortIndex;
                case "oldest-first":
                    return left.sortIndex - right.sortIndex;
                case "salary-high":
                    return (right.salaryInLakhs ?? -Infinity) - (left.salaryInLakhs ?? -Infinity);
                case "salary-low":
                    return (left.salaryInLakhs ?? Infinity) - (right.salaryInLakhs ?? Infinity);
                case "a-z":
                    return left.title.localeCompare(right.title);
                case "z-a":
                    return right.title.localeCompare(left.title);
                case "most-relevant":
                default:
                    return 0;
            }
        });

        return sortedJobs;
    }, [jobs, searchKeyword, searchLocation, selectedJobTypes, selectedExperience, selectedSalary, remoteFilter, sortBy]);

    // Reset the visible slice when filters/search/sort change.
    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setVisibleJobs(Math.min(PAGE_SIZE, filteredJobs.length || PAGE_SIZE));
    }, [searchKeyword, searchLocation, selectedJobTypes, selectedExperience, selectedSalary, remoteFilter, sortBy, filteredJobs.length]);

    const isFilterActive = Boolean(
        searchKeyword || searchLocation || selectedJobTypes.length > 0 || selectedExperience || selectedSalary !== DEFAULT_SALARY || remoteFilter !== "all"
    );

    const selectedJob = filteredJobs.find((job) => job.jobId === selectedJobId) ?? filteredJobs[0];

    // Buttons
    const showLoadMore = visibleJobs < filteredJobs.length || loadedJobs.length < totalAvailable;
    const showViewLess =
        visibleJobs > PAGE_SIZE;

    // Handlers
    const handleLoadMore = () => {
        if (visibleJobs < filteredJobs.length) {
            setVisibleJobs((previous) => Math.min(previous + PAGE_SIZE, filteredJobs.length));
            return;
        }

        if (loadedJobs.length < totalAvailable && !isFetching) {
            const nextPage = loadedPage.current + 1;
            setRequestedPage(nextPage);
            void fetchJobs({ page: nextPage, limit: API_PAGE_SIZE });
        }
    };

    const handleViewLess = () => {
        setVisibleJobs((prev) =>
            Math.max(prev - PAGE_SIZE, PAGE_SIZE)
        );
    };

    const toggleJobType = (value: string) => {
        if (value === "all") {
            setSelectedJobTypes([]);
            return;
        }

        setSelectedJobTypes((prev) => {
            const next = prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value];
            return next.length === 0 ? [] : next;
        });
    };

    const clearFilters = () => {
        setSearchKeyword("");
        setSearchLocation("");
        setSelectedJobTypes([]);
        setSelectedExperience("");
        setSelectedSalary(DEFAULT_SALARY);
        setRemoteFilter("all");
        setSortBy("most-relevant");
        setVisibleJobs(PAGE_SIZE);
    };

    const retryJobs = () => {
        void fetchJobs({ page: requestedPage, limit: API_PAGE_SIZE });
    };

    return (
        <div className="min-h-screen bg-[var(--bhn-bg)] text-[var(--bhn-text)]">
            <CareersHeader variant="jobs" activeTab="Jobs" />

            <div className="mx-auto max-w-[1680px] px-4 py-3 text-xs text-[var(--bhn-text-muted)] sm:px-6 lg:px-8">
                <span className="text-[#2D201B] font-medium">Home</span>
                <span className="mx-2">/</span>
                <span>Jobs</span>
            </div>

            <div className="mx-auto max-w-[1680px] px-4 py-5 sm:px-6 lg:px-8">
                <div className="space-y-6 w-full">
                    <div className="bhn-toolbar flex flex-col gap-3 sm:flex-row">
                        <label className="sr-only" htmlFor="job-keyword">Job title or keyword</label>
                        <input
                            id="job-keyword"
                            type="text"
                            placeholder="Job title / keyword"
                            value={searchKeyword}
                            onChange={(e) => setSearchKeyword(e.target.value)}
                            className="bhn-input flex-1"
                        />
                        <label className="sr-only" htmlFor="job-location">Job location</label>
                        <input
                            id="job-location"
                            type="text"
                            placeholder="Location"
                            value={searchLocation}
                            onChange={(e) => setSearchLocation(e.target.value)}
                            className="bhn-input flex-1"
                        />
                        <Button
                            onClick={() => setVisibleJobs(PAGE_SIZE)}
                            className="w-full sm:w-auto"
                        >
                            Search
                        </Button>
                    </div>

                    <Button
                        type="button"
                        variant="secondary"
                        className="w-full lg:hidden"
                        icon={<Filter size={16} />}
                        aria-expanded={mobileFiltersOpen}
                        aria-controls="job-filters"
                        onClick={() => setMobileFiltersOpen((open) => !open)}
                    >
                        {mobileFiltersOpen ? "Hide filters" : "Show filters"}
                    </Button>

                    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[240px_minmax(330px,440px)_minmax(0,1fr)]">
                        <div id="job-filters" className={mobileFiltersOpen ? "block" : "hidden lg:block"}>
                            <FilterSidebar
                                jobs={jobs}
                                selectedJobTypes={selectedJobTypes}
                                onJobTypeChange={toggleJobType}
                                selectedExperience={selectedExperience}
                                onExperienceChange={setSelectedExperience}
                                selectedSalary={selectedSalary}
                                onSalaryChange={setSelectedSalary}
                                remoteFilter={remoteFilter}
                                onRemoteFilterChange={setRemoteFilter}
                                onClearFilters={clearFilters}
                            />
                        </div>

                        <div className="min-w-0 space-y-4">
                            <div className="flex flex-col gap-4 border-b border-[var(--bhn-border)] pb-4">
                                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                                    <div>
                                        <p className="text-base font-bold text-[#2D201B]">
                                            {isLoading ? "Loading jobs..." : isFilterActive
                                                ? `${filteredJobs.length} matches in ${jobs.length} loaded jobs`
                                                : `${totalAvailable} Jobs Found`}
                                        </p>
                                        <p className="text-sm text-[#8A7A72] mt-1">
                                            {jobs.length < totalAvailable
                                                ? `Showing ${jobs.length} of ${totalAvailable} jobs loaded.`
                                                : "Personalized recommendations based on your profile"}
                                        </p>
                                    </div>

                                    <div className="flex items-center gap-2">
                                        <span className="text-sm text-[#8A7A72]">Sort by:</span>
                                        <select
                                            value={sortBy}
                                            onChange={(e) => setSortBy(e.target.value as SortOption)}
                                            className="bhn-select w-auto"
                                        >
                                            <option value="most-relevant">Most Relevant</option>
                                            <option value="newest-first">Newest First</option>
                                            <option value="oldest-first">Oldest First</option>
                                            <option value="salary-high">Salary High → Low</option>
                                            <option value="salary-low">Salary Low → High</option>
                                            <option value="a-z">A-Z</option>
                                            <option value="z-a">Z-A</option>
                                        </select>
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-3">
                                {isLoading && (
                                    <div className="bhn-card">
                                        <Spinner center />
                                        <p className="pb-8 text-center text-sm text-[#8A7A72]">Loading available jobs...</p>
                                    </div>
                                )}

                                {!isLoading && isError && loadedJobs.length === 0 && (
                                    <div className="bhn-card">
                                        <EmptyState
                                            icon={<BriefcaseBusiness size={28} />}
                                            title="Unable to load jobs"
                                            description={(error as { data?: { message?: string } } | undefined)?.data?.message || "Unable to load jobs right now."}
                                        />
                                        <div className="mt-4 flex justify-center">
                                            <Button variant="secondary" onClick={retryJobs}>Retry</Button>
                                        </div>
                                    </div>
                                )}

                                {!isLoading && !isError && loadedJobs.length === 0 && totalAvailable === 0 && (
                                    <div className="bhn-card">
                                        <EmptyState
                                            icon={<SearchX size={28} />}
                                            title="No jobs available"
                                            description="Check back soon for new openings."
                                        />
                                    </div>
                                )}

                                {!isLoading && loadedJobs.length > 0 && filteredJobs.length === 0 && (
                                    <div className="bhn-card">
                                        <EmptyState
                                            icon={<SearchX size={28} />}
                                            title="No jobs found"
                                            description={isError
                                                ? "The next page could not be loaded. Retry to keep searching."
                                                : loadedJobs.length < totalAvailable
                                                    ? "No matches in the jobs loaded so far. Load more to search the rest."
                                                    : searchKeyword || searchLocation
                                                        ? "No jobs match your search criteria."
                                                        : "No jobs are available right now."}
                                        />
                                    </div>
                                )}

                                {!isLoading && filteredJobs.length > 0 && (
                                    <>
                                        {filteredJobs.slice(0, visibleJobs).map((job, index) => (
                                            <JobCard
                                                key={`${job.title}-${index}`}
                                                {...job}
                                                selected={selectedJob?.jobId === job.jobId}
                                                onSelect={() => setSelectedJobId(job.jobId)}
                                            />
                                        ))}
                                    </>
                                )}

                                {isError && loadedJobs.length > 0 && (
                                    <div className="flex items-center justify-center gap-3 rounded-xl border border-[var(--bhn-error-200)] bg-[var(--bhn-error-50)] p-3 text-sm text-[var(--bhn-error-700)]" role="alert">
                                        <span>Could not load the next page of jobs.</span>
                                        <Button size="sm" variant="secondary" onClick={retryJobs}>Retry</Button>
                                    </div>
                                )}
                            </div>

                            {(showLoadMore || showViewLess) && (
                                <div className="flex justify-center gap-3 pt-6">
                                    {showLoadMore && (
                                        <Button
                                            onClick={handleLoadMore}
                                            disabled={isFetching}
                                            className="px-10 py-3 rounded-xl"
                                        >
                                            {isFetching ? "Loading jobs..." : visibleJobs < filteredJobs.length ? "Show more jobs" : "Load More Jobs"}
                                        </Button>
                                    )}

                                    {showViewLess && (
                                        <Button
                                            variant="secondary"
                                            onClick={handleViewLess}
                                            className="px-10 py-3 rounded-xl"
                                        >
                                            View Less
                                        </Button>
                                    )}
                                </div>
                            )}
                        </div>

                        <aside className="hidden min-w-0 lg:block">
                            <div className="sticky top-24 min-h-[560px] border-l border-[var(--bhn-border)] pl-6">
                                {selectedJob ? (
                                    <>
                                        <div className="flex items-start justify-between gap-4">
                                            <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-xl bg-[var(--bhn-surface-2)] text-[var(--bhn-brand-700)]">
                                                {selectedJob.companyLogo ? <img src={selectedJob.companyLogo} alt="" className="h-full w-full object-cover" /> : <Building2 size={24} />}
                                            </div>
                                            <a href={selectedJob.href} className="bhn-btn bhn-btn-primary bhn-btn-sm">Apply now <ArrowUpRight size={15} /></a>
                                        </div>
                                        <p className="mt-7 text-xs font-bold uppercase tracking-[0.12em] text-[var(--bhn-brand-700)]">{selectedJob.company}</p>
                                        <h2 className="mt-2 text-2xl font-bold leading-tight">{selectedJob.title}</h2>
                                        <div className="mt-4 flex flex-wrap gap-2">
                                            <span className="bhn-badge bhn-badge-neutral"><MapPin size={13} />{selectedJob.location}</span>
                                            <span className="bhn-badge bhn-badge-brand">{selectedJob.badgeText}</span>
                                        </div>
                                        <p className="mt-5 text-lg font-bold">{selectedJob.salary}</p>
                                        <div className="my-6 h-px bg-[var(--bhn-border)]" />
                                        <h3 className="text-base font-bold">About the role</h3>
                                        <p className="mt-3 whitespace-pre-line text-sm leading-7 text-[var(--bhn-text-muted)]">{selectedJob.details}</p>
                                        <div className="mt-6 flex flex-wrap gap-2">{selectedJob.tags.map((tag) => <span key={tag} className="bhn-badge bhn-badge-neutral">{tag}</span>)}</div>
                                        <a href={selectedJob.href} className="mt-7 inline-flex items-center gap-2 text-sm font-bold text-[var(--bhn-brand-700)] hover:underline">Open full job details <ArrowUpRight size={15} /></a>
                                    </>
                                ) : (
                                    <EmptyState icon={<BriefcaseBusiness size={28} />} title="Select a job" description="Choose a role to review its details." />
                                )}
                            </div>
                        </aside>
                    </div>
                </div>
            </div>
        </div>
    );
}
