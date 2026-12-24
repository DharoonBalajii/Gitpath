import { splitCode } from '@/lib/utils/code';

/** Text with `backticked` words shown as code. Works on any background. */
export function InlineCode({ children }: { children: string }) {
  return splitCode(children).map((part, i) =>
    i % 2 === 1 ? (
      <code
        key={i}
        className="rounded-md bg-[color-mix(in_srgb,currentColor_13%,transparent)] px-1.5 py-0.5 font-mono text-[0.875em] [overflow-wrap:anywhere]"
      >
        {withWholeOperators(part)}
      </code>
    ) : (
      part
    ),
  );
}

/** Browsers may start a new line after any hyphen, also in the middle of `-=` or `->`. */
function withWholeOperators(code: string) {
  return code.split(/(-[=>])/).map((part, i) =>
    i % 2 === 1 ? (
      <span key={i} className="whitespace-nowrap">
        {part}
      </span>
    ) : (
      part
    ),
  );
}
