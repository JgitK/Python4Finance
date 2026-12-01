import { FixtureBadge } from "@/components/ui";

const LINKS = [
  ["#ch-01", "Find"],
  ["#ch-02", "Mix"],
  ["#ch-03", "Fragile"],
  ["#ch-04", "Tame"],
  ["#ch-05", "Portfolio"],
] as const;

/** The slim menu bar at the top of the page. */
export function MenuBar() {
  return (
    <div className="da-container menubar-wrap">
      <nav className="da-menubar" aria-label="Chapters">
        <a className="da-menu-item bold" href="#ch-00">
          markowitz.walk
        </a>
        {LINKS.map(([href, label]) => (
          <a key={href} className="da-menu-item hide-narrow" href={href}>
            {label}
          </a>
        ))}
        <span className="da-menu-clock">
          <FixtureBadge />
        </span>
      </nav>
    </div>
  );
}
