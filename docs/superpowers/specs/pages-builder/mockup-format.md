# Mockup format and look (for chats that make Pages mockups)

The .dc.html files here (R4-01, R4-02) are design-canvas boards. Copy R4-01.dc.html's structure exactly.

## The look (strict)
- Fonts: "Inter Tight" for headings and labels, "Gothic A1" for body. Load both with this in <helmet>:
  <link href="https://fonts.googleapis.com/css2?family=Gothic+A1:wght@400;700&family=Inter+Tight:wght@500;700&display=swap" rel="stylesheet">
- Colours ONLY: navy #002885, ink #1a1a1a, white #ffffff, light grays #f4f4f4 #e6e6e6 #c3cde8, guide blue #8fa5e6,
  one alert red #d0021b used at most once.
- Square corners everywhere (no border-radius). No shadows. No transparency or opacity on anything. No gray text: all
  text is ink, navy or white.
- No dots in copy: no bullet dots, no ellipses, no full stop at the end of a label or a short line.
- Buttons are real <button> elements, at least 40px tall.

## The file format (strict, or it will not render)
Write exactly ONE file at the path you are given. Copy the structure of the working example at
docs/superpowers/specs/pages-builder/R4-01.dc.html (read it first). Rules:
- Keep the line <script src="./support.js"></script> in <head> exactly.
- All markup inside <x-dc> ... </x-dc>; styles in <helmet><style>; mostly inline style="" attributes.
- The root <div> is fixed size: width:1200px;height:800px (unless your brief says otherwise) and the
  data-props $preview must match: data-props='{"$preview":{"width":1200,"height":800}}'.
- Logic: <script type="text/x-dc" data-dc-script data-props='...'> with `class Component extends DCLogic { renderVals() { ... } }`,
  plain JavaScript, no imports. Read state as `const st = this.state || {}` with defaults; change it with this.setState({...}).
- Template holes {{ name }} are dotted lookups ONLY (no expressions, no !, no +, no function calls). Compute everything in
  renderVals() and return it by name. Event handlers: onClick="{{ fnName }}" where fnName is a function returned from renderVals.
- Loops: <sc-for list="{{ items }}" as="it" hint-placeholder-count="3"> ... {{ it.label }} ... </sc-for>.
  Conditionals: <sc-if value="{{ flag }}" hint-placeholder-val="{{ true }}"> ... </sc-if>.
  Per-item styles: compute a style string per item in renderVals and bind style="{{ it.style }}".
- Close every tag, quote every attribute. No innerHTML, no document.querySelector, no <iframe>, no images or external
  files (draw everything with divs), no emoji, no keydown handlers. Icons, if any: small inline <svg> with stroke only.
- Keep it under about 15,000 characters.
- Make at least the main idea clickable (switch modes, flip pages, pick a row) using state. It must look right before
  any click too.


## Real picture shapes
- Every picture has a real shape and keeps it: 4:5 (portrait), 3:2, 16:9, or 1:1. Height always follows width by that ratio. Never stretch a picture into a strip.
- A single picture row is about one screen tall: a 16:9 picture edge to edge on a 1200 wide page is 675 tall. Two 4:5 pictures side by side are each about 600 wide and 750 tall.
- Dealt pictures are still big: the smallest dealt picture spans at least a third of the page width; most span half or more. Empty space comes from where they sit, not from shrinking them to stamps.
- The page is therefore tall (several screens). Draw the page at a scale where about one and a half screens are visible, and let the page area scroll (overflow:auto), so Chris scrolls through it like the real site.
- Text stays readable: body 16px or larger at the drawn scale where possible; keep the heading big.
