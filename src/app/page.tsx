import Link from "next/link";

export default function HomePage() {
  return <div className="landing">
    <header className="landing-nav">
      <Link className="brand" href="/"><span className="brand-mark">R</span><span className="brand-copy">RO SCOUT<small>OPPORTUNITY INTELLIGENCE</small></span></Link>
      <div className="landing-actions"><Link className="button button-quiet" href="/sign-in">Sign in</Link><Link className="button button-primary" href="/sign-up">Create account</Link></div>
    </header>
    <main>
      <section className="hero">
        <div>
          <div className="eyebrow">Research Roblox experiences with evidence</div>
          <h1>Find the signal in a fast moving game market.</h1>
          <p>RoScout brings public Roblox game data, history, and transparent opportunity scoring into one research workspace. Every statistic keeps its source and observation time.</p>
          <div className="hero-cta"><Link className="button button-primary" href="/discover">Explore opportunities <span aria-hidden="true">→</span></Link><Link className="button" href="/sign-up">Create a free account</Link></div>
          <p style={{ fontSize: 12, marginTop: 18 }}>Scores are analytical estimates, not valuations or guarantees. RoScout is not affiliated with Roblox.</p>
        </div>
        <div className="hero-panel" aria-label="RoScout product principles">
          <div className="hero-panel-top"><strong>RESEARCH WORKSPACE</strong><span>Evidence first</span></div>
          <div className="signal-row"><div><strong>Public game metrics</strong><small>CCU · visits · favorites · freshness</small></div><span className="signal-score">Attributed</span></div>
          <div className="signal-row"><div><strong>Separate opportunity score</strong><small>Potential and confidence stay distinct</small></div><span className="signal-score">Explained</span></div>
          <div className="signal-row"><div><strong>Private watchlists</strong><small>Persistent, account-scoped research</small></div><span className="signal-score">Saved</span></div>
          <div className="signal-row"><div><strong>Independent scanner</strong><small>Durable jobs with visible provider status</small></div><span className="signal-score">Auditable</span></div>
        </div>
      </section>
      <section className="landing-features" aria-label="Platform features">
        <article className="feature"><h3>Real data, clearly labeled</h3><p>Store source URLs, observation timestamps, and missing values. No sample stats are presented as live data.</p></article>
        <article className="feature"><h3>Transparent scoring</h3><p>Potential reflects available evidence. Confidence reflects completeness, reliability, freshness, and history.</p></article>
        <article className="feature"><h3>Safer seller workflows</h3><p>Public identity signals are not treated as ownership proof. Uncertain claims go to manual review.</p></article>
      </section>
    </main>
    <footer className="landing-footer">RoScout is an independent research service and is not affiliated with Roblox Corporation. Data availability and freshness depend on public provider surfaces.</footer>
  </div>;
}
