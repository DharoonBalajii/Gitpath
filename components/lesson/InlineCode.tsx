import { splitCode } from '@/lib/utils/code';

/** Text with `backticked` words shown as code. Works on any background. */
export function InlineCode({ children }: { children: string }) {
  return splitCode(children).map((part, i) =>
    i % 2 === 1 ? (
      <code
        key={i}
        className="rounded-md bg-[color-mix(in_srgb,currentColor_13%,transparent)] px-1.5 py-0.5 font-mono text-[0.875em] [overflow-wrap:anywhere]"
      >
        {part}
      </code>
    ) : (
      part
    ),
  );
}
