import { Link, Outlet } from '@tanstack/react-router';

/** The shell every route renders into: navigation plus the routed page. */
export function RootLayout() {
  return (
    <div className="bg-background text-foreground min-h-screen">
      <header className="border-border border-b">
        <nav className="mx-auto flex max-w-5xl gap-4 px-6 py-4 text-sm">
          <Link to="/" className="font-semibold">
            tibia-idle
          </Link>
          <Link to="/characters" className="text-muted-foreground hover:text-foreground">
            Characters
          </Link>
          <Link to="/captures" className="text-muted-foreground hover:text-foreground">
            Captures
          </Link>
          <Link to="/bosses" className="text-muted-foreground hover:text-foreground">
            Bosses
          </Link>
          <Link to="/planner/talents" className="text-muted-foreground hover:text-foreground">
            Talents
          </Link>
          <Link to="/planner/target" className="text-muted-foreground hover:text-foreground">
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
