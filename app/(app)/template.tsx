/** A template re-mounts on every navigation, so each page rises into place. */
export default function AppTemplate({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-[1120px] animate-rise">{children}</div>;
}
