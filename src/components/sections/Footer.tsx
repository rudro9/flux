import { FluxLogo } from "../ui/Logo";

export default function Footer() {
  return (
    <footer className="border-t border-powder/10 px-6 py-12">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-6 md:flex-row">
        <div><FluxLogo /><p className="mt-3 text-sm text-powder/60">Share. Receive. Disappear.</p></div>
        <nav aria-label="Footer" className="flex gap-6 text-sm text-powder/80">
          {[["#how", "How it works"], ["#privacy", "Privacy"], ["#features", "Features"], ["#faq", "FAQ"]].map(([h, l]) => (
            <a key={h} href={h} className="hover:text-snow">{l}</a>))}
        </nav>
        <p className="text-xs text-powder/50">No accounts. No cloud storage.</p>
      </div>
      <p className="mx-auto mt-10 max-w-6xl border-t border-powder/10 pt-6 text-center text-sm text-powder/70">
        Created by{" "}
        <a href="https://rvrudro.me" target="_blank" rel="noopener noreferrer" className="font-medium text-powder transition-colors hover:text-snow">
          Ashanur Islam Rudro
        </a>
      </p>
    </footer>
  );
}
