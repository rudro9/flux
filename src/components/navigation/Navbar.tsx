import { ArrowRight } from "lucide-react";
import { FluxLogo } from "../ui/Logo";

const LINKS = [
  { href: "#home", label: "Home" },
  { href: "#how", label: "How it works" },
  { href: "#privacy", label: "Privacy" },
  { href: "#features", label: "Features" },
];

export default function Navbar() {
  return (
    <header className="fixed inset-x-0 top-4 z-50 px-4">
      <nav
        className="mx-auto flex max-w-5xl items-center justify-between rounded-full border border-powder/15 bg-midnight/55 py-2 pl-5 pr-2 backdrop-blur-xl"
        aria-label="Main"
      >
        <a href="#home" aria-label="Flux home"><FluxLogo /></a>
        <ul className="hidden items-center gap-7 text-sm text-powder md:flex">
          {LINKS.map((l) => (
            <li key={l.href}><a className="transition-colors hover:text-snow" href={l.href}>{l.label}</a></li>
          ))}
        </ul>
        <a
          href="#workspace"
          className="inline-flex items-center gap-2 rounded-full bg-deep px-5 py-2.5 text-sm font-semibold text-snow ring-1 ring-ocean/50 transition hover:bg-ocean"
        >
          Start Sharing <ArrowRight size={16} />
        </a>
      </nav>
    </header>
  );
}
