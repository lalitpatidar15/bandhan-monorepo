export type JobPortalRole = "jobseeker" | "recruiter";

export function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
}

export function setJobPortalSession(token: string, role: JobPortalRole) {
  if (typeof window === "undefined") return;
  localStorage.setItem("token", token);
  localStorage.setItem("role", role);
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `bandhan_job_token=${encodeURIComponent(token)}; Path=/; Max-Age=604800; SameSite=Lax${secure}`;
  document.cookie = `bandhan_job_role=${role}; Path=/; Max-Age=604800; SameSite=Lax${secure}`;
}

export function clearJobPortalSession() {
  if (typeof window === "undefined") return;
  localStorage.removeItem("token");
  localStorage.removeItem("role");
  document.cookie = "bandhan_job_token=; Path=/; Max-Age=0; SameSite=Lax";
  document.cookie = "bandhan_job_role=; Path=/; Max-Age=0; SameSite=Lax";
}

export function centralLoginUrl() {
  return process.env.NEXT_PUBLIC_CENTRAL_LOGIN_URL || (process.env.NODE_ENV === "production" ? "https://bandhaneventshub.com/login" : "http://localhost:3000/login");
}

export function readTokenRole(token: string): JobPortalRole | null {
  try {
    const encoded = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, "=")));
    if (payload.exp && payload.exp * 1000 <= Date.now()) return null;
    return payload.role === "jobseeker" || payload.role === "recruiter" ? payload.role : null;
  } catch {
    return null;
  }
}
