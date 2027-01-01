"use client";

// Covers the one gap app/error.tsx can't: an error thrown by the root
// layout itself (app/layout.tsx), which that boundary can't catch since
// it's rendered *by* the root layout, not a child of it. Has to render
// its own complete html/body - it replaces the root layout entirely
// while active, so none of app/layout.tsx's own markup (TopNav, fonts,
// the dark colour-scheme meta) is available to inherit here.
export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en" className="dark h-full antialiased">
      <body className="min-h-full flex flex-col items-center justify-center px-4 text-center bg-black text-white">
        <p className="text-lg font-bold">Something went wrong</p>
        <p className="mt-1.5 text-sm text-zinc-400 max-w-sm">
          The site couldn&apos;t load right now. Try again in a moment.
        </p>
        <button
          type="button"
          onClick={() => reset()}
          className="mt-5 px-5 py-2 rounded-full text-sm font-semibold bg-gradient-to-r from-[#00ff85] to-[#04f5ff] text-[#04211a] hover:opacity-90 transition-opacity"
        >
          Try again
        </button>
      </body>
    </html>
  );
}
