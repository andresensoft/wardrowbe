export function Hanger({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 40"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M32 24v-5c6-2 7-12 0-13-4 0-6 3-6 6M32 24 6 38h52Z" />
    </svg>
  );
}
