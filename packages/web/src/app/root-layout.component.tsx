import { Link, Outlet } from '@tanstack/react-router';

/** The shell every route renders into: navigation plus the routed page. */
export function RootLayout() {
  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100">
      <header className="border-b border-neutral-800">
        <nav className="mx-auto flex max-w-5xl gap-4 px-6 py-4 text-sm">
          <Link to="/" className="font-semibold">
            tibia-idle
          </Link>
          <Link to="/characters" className="text-neutral-400 hover:text-neutral-100">
            Characters
          </Link>
          <Link to="/captures" className="text-neutral-400 hover:text-neutral-100">
            Captures
          </Link>
          <Link to="/bosses" className="text-neutral-400 hover:text-neutral-100">
            Bosses
          </Link>
          <Link to="/planner/talents" className="text-neutral-400 hover:text-neutral-100">
            Talents
          </Link>
          <Link to="/planner/target" className="text-neutral-400 hover:text-neutral-100">
            Target context
          </Link>
        </nav>
      </header>
      <main className="mx-auto max-w-5xl px-6 py-8">
        <Outlet />
      </main>
    </div>
  );
}
