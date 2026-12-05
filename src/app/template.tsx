// Remounts when the first path segment changes, which replays the fade. Opacity
// only: a transform here would unpin every sticky and fixed element in the page.
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="animate-route-enter">{children}</div>
}
