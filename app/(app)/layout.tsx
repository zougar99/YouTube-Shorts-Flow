import type { ReactNode } from "react";
import { CommandPalette } from "@/components/CommandPalette";
import { Sidebar } from "@/components/Sidebar";

/**
 * On phones and tablets the page is a normal block (top bar, content, bottom
 * tab bar). From `lg` up it becomes a two-column layout: sticky sidebar +
 * content. The sidebar must stay out of the flex row on small screens,
 * otherwise its mobile top bar would squeeze the content.
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen lg:flex">
      <Sidebar />
      <main className="min-w-0 lg:flex-1">
        <div className="mx-auto w-full max-w-7xl px-4 pb-24 pt-6 sm:px-6 lg:px-8 lg:pb-10">
          {children}
        </div>
      </main>
      <CommandPalette />
    </div>
  );
}
