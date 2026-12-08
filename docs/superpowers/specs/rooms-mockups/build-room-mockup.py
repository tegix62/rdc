import re, os
src = open('dist/work/adelante-barbell-club/index.html').read()
head, rest = src.split('<main', 1)
main_open = '<main' + rest.split('>', 1)[0] + '>'
tail = rest[rest.find('</main>'):]
head = re.sub(r'<title>.*?</title>', '<title>Halfmoon Coffee — Room</title>', head, flags=re.S)

NEW_CSS = """
<style>
/* NEW elements only - everything else is the site's existing CSS.
   Hard edges, 1px rules, site tokens. Each is Chris's call. */
.room-sec{max-width:var(--content-width);margin:0 auto;padding:var(--space-5) 0 0}
.room-phases{list-style:none;margin:0;padding:0;border:1px solid #fff;min-width:15rem;font:500 .8125rem/1.2 var(--font-heading)}
.room-phases li{padding:.5rem .75rem;border-top:1px solid #4d69aa;color:#8fa0c9;display:flex;justify-content:space-between;gap:1rem}
.room-phases li:first-child{border-top:0}
.room-phases li.is-done{color:#fff}
.room-phases li.is-current{color:var(--color-navy);background:#fff}
.room-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(9.5rem,1fr));gap:2px}
.room-tile{position:relative;aspect-ratio:1;background:var(--color-gray-light);margin:0}
.room-tile::after{content:'';position:absolute;inset:18%;border:1px solid #d6d6d6;border-radius:0}
.room-num{position:absolute;top:.35rem;left:.45rem;z-index:1;font:600 1.5rem/1 var(--font-heading);letter-spacing:var(--track-tight);color:var(--color-navy)}
.room-tile.is-picked{outline:1px solid var(--color-navy);outline-offset:-1px}
.room-tile.is-picked .room-pick{position:absolute;bottom:.4rem;right:.45rem;z-index:1;font:500 .6875rem/1 var(--font-heading);color:var(--color-navy)}
.room-tiles--anchors{grid-template-columns:repeat(3,1fr);margin-bottom:2px}
.room-tiles--anchors .room-tile{aspect-ratio:4/3}
.room-loom{aspect-ratio:16/9;max-height:26rem;background:var(--color-ink);display:grid;place-items:center;color:#fff;font:500 .875rem var(--font-heading);margin-bottom:var(--space-3)}
.room-scope{display:grid;grid-template-columns:11rem 1fr;border:1px solid var(--color-border);font-size:.875rem;line-height:var(--lh-prose)}
.room-scope dt,.room-scope dd{margin:0;padding:.6rem .75rem;border-top:1px solid var(--color-border)}
.room-scope dt{font:500 .8125rem/1.5 var(--font-heading);color:var(--color-gray)}
.room-scope dt:first-of-type,.room-scope dt:first-of-type+dd{border-top:0}
.room-ledger{border-top:1px solid var(--color-ink)}
.room-note{display:grid;grid-template-columns:8rem 1fr auto;gap:var(--space-2);padding:.75rem 0;border-bottom:1px solid var(--color-border);font-size:.875rem;line-height:var(--lh-prose)}
.room-note__kind{font:600 .75rem/1.5 var(--font-heading);text-transform:uppercase;letter-spacing:.04em;color:var(--color-navy)}
.room-note__meta{display:block;font-size:.75rem;color:var(--color-gray)}
.room-note__state{font:500 .75rem/1.5 var(--font-heading);color:var(--color-gray);text-align:right;white-space:nowrap}
.room-note.is-superseded{color:var(--color-gray)}
.room-note.is-superseded p{text-decoration:line-through}
.room-note .button{padding:.35rem .75rem;font-size:.75rem;min-height:0}
.room-compose{display:flex;gap:var(--space-1);margin-top:var(--space-2)}
.room-compose textarea{flex:1;font:inherit;font-size:.875rem;border:1px solid var(--color-border);border-radius:0;padding:.5rem .6rem;min-height:2.6rem}
.room-files{border-top:1px solid var(--color-ink);font-size:.875rem}
.room-files a{display:flex;justify-content:space-between;padding:.6rem 0;border-bottom:1px solid var(--color-border);color:var(--color-ink);text-decoration:none}
.room-files span{color:var(--color-gray);font-size:.75rem}
.room-earlier summary{display:flex;justify-content:space-between;padding:.7rem 0;border-bottom:1px solid var(--color-border);font:500 .9375rem var(--font-heading);cursor:pointer;list-style:none}
.room-earlier{border-top:1px solid var(--color-ink)}
.room-disclaimer{font-size:.75rem;color:var(--color-gray);margin-top:var(--space-1)}
@media (max-width:40rem){.room-scope{grid-template-columns:1fr}.room-scope dd{border-top:0;padding-top:0}.room-note{grid-template-columns:1fr}.room-note__state{text-align:left}.room-tiles{grid-template-columns:repeat(3,1fr)}.room-num{font-size:1.125rem}.room-sec{padding:var(--space-4) 0 0}}
</style>
"""

def tiles(nums, picked=(), cls='room-tiles'):
    out = [f'<div class="{cls}">']
    for n in nums:
        p = ' is-picked' if n in picked else ''
        pk = '<span class="room-pick">Picked</span>' if n in picked else ''
        out.append(f'<figure class="room-tile{p}"><span class="room-num">{n}</span>{pk}</figure>')
    out.append('</div>')
    return ''.join(out)

phases = [('Moodboard &amp; discovery','done','Nov 4'),('Rough sketches','current','Nov 18'),('Directions','',''),('Preliminary','',''),('Refinement','',''),('Vector','',''),('Handoff','','')]
ph_html = '<ul class="room-phases">' + ''.join(f'<li class="{"is-"+s if s else ""}"><span>{n}</span><span>{d or ("Now" if s=="current" else "")}</span></li>' for n,s,d in phases) + '</ul>'

body = f"""
<section class="work-identity full-bleed"><div class="work-identity__inner">
 <div class="work-identity__main">
  <div class="work-identity__head"><h1>Halfmoon Coffee</h1></div>
  <div class="work-identity__summary"><p>Round one of sketches is up: 24 directions off the moodboard, leaning on the 1950s roaster tins you picked (moodboard 3, 7 and 12). Text me the numbers that catch your eye, or note them below.</p></div>
 </div>
 <div class="work-identity__aside">{ph_html}</div>
</div></section>

<section class="room-sec">
 <p class="section-label">Rough sketches — current</p>
 <div class="room-loom">▶ Loom · Walkthrough of round one · 4:12</div>
 {tiles(range(1,25), picked=(4,11,17))}
 <p class="room-disclaimer">Internal deliverable. Property of Rumeau Design Co. For internal process review only; not a final deliverable.</p>
</section>

<section class="room-sec">
 <p class="section-label">Scope</p>
 <dl class="room-scope">
  <dt>Final deliverables</dt><dd>Primary mark, secondary lockup, badge; positive and negative; two-colour and one-colour; AI, SVG, PDF, PNG, JPG.</dd>
  <dt>Revisions included</dt><dd>Two rounds of refinement on one chosen direction.</dd>
  <dt>Process vs. final</dt><dd>Sketches, rounds and moodboards are internal process work and remain the designer's property. Final deliverables are the files handed off at the end.</dd>
 </dl>
</section>

<section class="room-sec">
 <p class="section-label">Notes</p>
 <div class="room-ledger">
  <div class="room-note"><span class="room-note__kind">Decision</span><div><p>Lead with the roaster-tin era (moodboard 3, 7, 12). No mascot.</p><span class="room-note__meta">Chris · from call · Nov 6</span></div><span class="room-note__state">Confirmed by Jordan · Nov 7</span></div>
  <div class="room-note is-superseded"><span class="room-note__kind">Decision</span><div><p>Wordmark in a condensed sans.</p><span class="room-note__meta">Chris · from text · Nov 9 · replaced by the note below</span></div><span class="room-note__state">Confirmed by Sam · Nov 9</span></div>
  <div class="room-note"><span class="room-note__kind">Decision</span><div><p>Wordmark hand-lettered, slab-adjacent; sans only for small sizes.</p><span class="room-note__meta">Chris · from email · Nov 12</span></div><span class="room-note__state"><a class="button" href="#">Confirm</a></span></div>
  <div class="room-note"><span class="room-note__kind">Note</span><div><p>Really into 4 and 11. Could 17 work as a cup sleeve?</p><span class="room-note__meta">Jordan · on page · #4, #11, #17 · Nov 19</span></div><span class="room-note__state">Open</span></div>
  <div class="room-note"><span class="room-note__kind">Change request</span><div><p>Add a seasonal sub-mark for holiday cups.</p><span class="room-note__meta">Jordan · from text · Nov 20 · Outside scope: new deliverable, +$450, +4 days</span></div><span class="room-note__state"><a class="button" href="#">Confirm</a></span></div>
 </div>
 <div class="room-compose"><textarea placeholder="Add a note (mention numbers like #4)"></textarea><a class="button button--outline" href="#">Add</a></div>
</section>

<section class="room-sec">
 <p class="section-label">Moodboard</p>
 {tiles((3,7,12), cls='room-tiles room-tiles--anchors')}
 {tiles([n for n in range(1,22) if n not in (3,7,12)])}
</section>

<section class="room-sec">
 <p class="section-label">Files</p>
 <div class="room-files">
  <a href="#">Primary mark — positive.svg <span>SVG · 48 KB</span></a>
  <a href="#">Primary mark — negative.svg <span>SVG · 47 KB</span></a>
  <a href="#">Badge — two colour.pdf <span>PDF · 312 KB</span></a>
  <a href="#"><strong>Download everything (.zip)</strong> <span>14 files · 6.1 MB</span></a>
 </div>
 <p class="room-disclaimer">Shown once Handoff is the current phase.</p>
</section>

<section class="room-sec">
 <p class="section-label">Earlier phases</p>
 <div class="room-earlier"><details><summary><span>Moodboard &amp; discovery</span><span>Nov 4 – Nov 18</span></summary></details></div>
</section>

<div class="page-ask"><div class="page-ask__buttons"><a class="button" href="#">Leave a Google review</a><a class="button button--outline" href="#">Refer someone</a></div></div>
"""
os.makedirs('dist/_mock', exist_ok=True)
page = head.replace('</head>', NEW_CSS + '</head>') + main_open + body + tail
page = re.sub(r'<script\b[^>]*>.*?</script>', '', page, flags=re.S)
open('dist/_mock/room.html','w').write(page)
print('ok', len(page))
