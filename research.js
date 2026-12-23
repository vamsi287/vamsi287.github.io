/* The public weekly research archive reads structured data only. */
window.AtlasResearch = (() => {
  const entity = {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"};
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => entity[c]);
  const list = value => Array.isArray(value) ? value : [];
  const isDate = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(value+"T00:00:00Z").getTime());
  const formatDate = value => isDate(value) ? new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(value+"T00:00:00Z")) : "Date unavailable";
  function safeUrl(value) {
    try { const u=new URL(value); return u.protocol==="https:" && !u.username && !u.password ? u.href : ""; }
    catch { return ""; }
  }
  const sourceLinks = sources => list(sources).map(s => {
    const href = safeUrl(s?.url);
    return href ? '<li><a href="'+esc(href)+'" target="_blank" rel="noopener noreferrer">'+esc(s.label || "Source")+' <span aria-hidden="true">↗</span></a></li>' : "";
  }).filter(Boolean).join("");
  function renderSection(s) {
    const links = sourceLinks(s.sources);
    const body = list(s.body).map(p=>'<p>'+esc(p)+'</p>').join("");
    const steps = list(s.steps).map(p=>'<li>'+esc(p)+'</li>').join("");
    const verification = list(s.verification).map(p=>'<li>'+esc(p)+'</li>').join("");
    const commands = list(s.commands).map(c=>'<div class="research-code"><h4>'+esc(c.label || "Commands")+'</h4><pre><code>'+esc(c.code)+'</code></pre></div>').join("");
    return '<section class="research-section"><div class="research-category">'+esc(s.category || "Technical note")+'</div><h3>'+esc(s.title)+'</h3>'+body+
      (steps?'<h4>Lab steps</h4><ol>'+steps+'</ol>':"")+commands+
      (verification?'<h4>Verification</h4><ul>'+verification+'</ul>':"")+
      (links?'<div class="research-sources"><h4>Sources</h4><ul>'+links+'</ul></div>':"")+'</section>';
  }
  function renderEdition(edition, latest) {
    const meta = '<div class="research-date"><time datetime="'+esc(edition.date)+'">'+formatDate(edition.date)+'</time></div>';
    const content = '<p class="research-summary">'+esc(edition.summary)+'</p>'+list(edition.sections).filter(s=>s&&typeof s.title==="string").map(renderSection).join("");
    if(latest) return '<article class="panel research-edition"><header class="research-edition-head">'+meta+'<h2>'+esc(edition.title)+'</h2></header>'+content+'</article>';
    return '<details class="panel research-edition research-older"><summary>'+meta+'<h3>'+esc(edition.title)+'</h3></summary><div>'+content+'</div></details>';
  }
  function page() {
    return '<div class="research-banner"><div><strong>Network engineering weekly briefing</strong><p>Routing, data centres, security, cloud, automation and emerging infrastructure.</p></div><div class="research-schedule"><span>Published weekly</span><strong>Friday · 23:00 GMT</strong></div></div>'+
      '<div id="researchFeed" class="research-feed" aria-live="polite"><p>Loading research archive…</p></div>'+
      '<p class="research-note">Public, educational summaries. Verify configuration examples and advisories against official documentation before using them in production.</p>';
  }
  function renderFeed(data) {
    if (!data || data.schemaVersion !== 1 || !Array.isArray(data.editions)) throw Error("Invalid archive");
    const editions = data.editions.filter(e=>e&&isDate(e.date)&&typeof e.title==="string"&&Array.isArray(e.sections)).sort((a,b)=>b.date.localeCompare(a.date));
    if(!editions.length) return '<section class="panel research-empty"><h2>No editions published yet</h2><p>The first briefing is scheduled for Friday, 25 December 2026. New reports will be added here after each research run.</p><a class="btn secondary" href="#labs">Explore existing labs</a></section>';
    const [latest,...older] = editions;
    return '<div class="section-head research-feed-head"><div><h2>Latest edition</h2><p>Technical research, verified references and a practical lab.</p></div></div>'+renderEdition(latest,true)+
      (older.length?'<section class="research-archive"><h2>Previous editions</h2>'+older.map(e=>renderEdition(e,false)).join("")+'</section>':"");
  }
  async function load() {
    const container = document.getElementById("researchFeed");
    if(!container) return;
    try {
      const response=await fetch("research-updates.json",{cache:"no-store"});
      if(!response.ok) throw Error("Archive unavailable");
      const data=await response.json();
      if(container.isConnected) container.innerHTML=renderFeed(data);
    } catch {
      if(container.isConnected) container.innerHTML='<div class="panel research-empty"><h2>Research archive unavailable</h2><p>Please try again shortly.</p></div>';
    }
  }
  return {page,load,renderFeed};
})();
