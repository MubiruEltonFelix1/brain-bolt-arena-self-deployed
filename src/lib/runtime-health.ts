const counts = { resync:0, channel:0, remote:0, render: 0, script: 0, rejection: 0, roster: 0, graphics: 0, settings: 0, grade: 0 };

export function recordIssue(kind: keyof typeof counts) {
  if (typeof window !== "undefined") counts[kind]++;
}

export function runtimeHealth() {
  return { ...counts };
}

export function monitorBrowser() {
  const script = () => recordIssue("script");
  const rejection = () => recordIssue("rejection");
  window.addEventListener("error", script);
  window.addEventListener("unhandledrejection", rejection);
  return () => {
    window.removeEventListener("error", script);
    window.removeEventListener("unhandledrejection", rejection);
  };
}
