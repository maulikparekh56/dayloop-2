export default function Logo({ className = "size-9" }: { className?: string }) {
  return <svg data-testid="app-logo" viewBox="0 0 512 512" role="img" aria-label="Dayloop" className={className}><rect width="512" height="512" rx="112" style={{ fill: "var(--primary)" }} /><circle cx="256" cy="256" r="138" fill="none" stroke="#fff" strokeWidth="40" strokeLinecap="round" strokeDasharray="690 180" transform="rotate(-50 256 256)" /><polyline points="198,262 244,308 330,212" fill="none" stroke="#fff" strokeWidth="40" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
