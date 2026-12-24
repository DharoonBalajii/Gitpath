/** Title and one-line introduction at the top of an app page. */
export function PageHeader({
  title,
  children,
  action,
}: {
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-[2.25rem] font-extrabold leading-tight tracking-tight sm:text-[2.75rem]">
          {title}
        </h1>
        {children && <p className="mt-1.5 max-w-xl text-pretty text-lg leading-relaxed text-muted-foreground">{children}</p>}
      </div>
      {action}
    </div>
  );
}
