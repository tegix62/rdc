building the fake Presentation host from studio/node_modules...
  built (171 KB)

1. Handshake

    +    1ms  embedding https://preview.rumeau-design-co.pages.dev/about
    +  298ms  iframe fired load
    +  302ms  status -> idle
    +  303ms  status -> handshaking
    +  304ms  channel started, waiting for the page to answer
    +  811ms  status -> connected
    +  818ms  page -> visual-editing/toggle {"enabled":true}
    +  833ms  page -> visual-editing/toggle {"enabled":false}
    +  835ms  page -> visual-editing/toggle {"enabled":true}

  ok   Presentation connected to the site

2. The Edit toggle

    overlay state on connect: {"hostExists":true,"childCount":15,"elementsMarked":0}
    after one toggle:         {"hostExists":true,"childCount":1,"elementsMarked":0}
    after toggling back:      {"hostExists":true,"childCount":15,"elementsMarked":0}

  ok   the site has an overlay host element
  ok   the Edit toggle flips the overlay
  ok   toggling again flips it back

3. Hovering something an editor would click

    text nodes carrying stega: 15 (19640 marker chars)
      <h1> "hris Rumeau"
      <p> "My name's Chris. Rumeau Design Co (RDC) "
      <p> "I sketch extensively before anything goe"
      <p> "I studied design academically (Pratt Ins"
      <p> "I work best with clients who already hav"
      <span.peek__caption> "Adelante Barbell Club"
      <span.peek__caption> "Hug a Mug Coffeehouse & Ceramics Studio"
      <span.peek__caption> "DumpStat, a D&D Podcast"
      <span.peek__caption> "Chateau Seven"
      <a.site-footer__social-link> "Instagram"
      <a> "Adelante Barbell Club"
      <a> "Chateau Seven"
      <a> "DumpStat, a D&D Podcast"
      <a> "Hug a Mug Coffeehouse & Ceramics Studio"
      <a> "Two Point Oh"
    a @977,36 "Portfolio" -> highlighted 1440x900
    a @1055,36 "About" -> highlighted 1440x900
    a @1123,36 "Video" -> highlighted 1440x900
    a @1220,36 "Contact" -> highlighted 1440x900
    h1 @904,139 "Chris Rumeau" -> highlighted 1440x900
    p @815,208 "My name's Chris. Rumeau Design C" -> highlighted 1440x900

    overlay DOM: div.sc-iqA-dME eODbZr div.StyledBox-sc-pzvqiz-0 sL div.StyledBox-sc-pzvqiz-0 sL div.StyledBox-sc-pzvqiz-0 sL div div.StyledBox-sc-pzvqiz-0 sL div.StyledBox-sc-pzvqiz-0 sL div.StyledBox-sc-pzvqiz-0 sL div.StyledBox-sc-pzvqiz-0 sL div.StyledBox-sc-pzvqiz-0 sL div.StyledBox-sc-pzvqiz-0 sL div.StyledBox-sc-pzvqiz-0 sL div.StyledBox-sc-pzvqiz-0 sL div.StyledBox-sc-pzvqiz-0 sL div.StyledBox-sc-pzvqiz-0 sL div.StyledBox-sc-pzvqiz-0 sL div.StyledBox-sc-pzvqiz-0 sL
  ok   hovering draws an editable target
    +    1ms  embedding https://preview.rumeau-design-co.pages.dev/about
    +  298ms  iframe fired load
    +  302ms  status -> idle
    +  303ms  status -> handshaking
    +  304ms  channel started, waiting for the page to answer
    +  811ms  status -> connected
    +  818ms  page -> visual-editing/toggle {"enabled":true}
    +  833ms  page -> visual-editing/toggle {"enabled":false}
    +  835ms  page -> visual-editing/toggle {"enabled":true}
    + 2355ms  page -> visual-editing/toggle {"enabled":false}
    + 3860ms  page -> visual-editing/toggle {"enabled":true}

  console from inside the frame:
    [info] [sanity] visual editing mounted in 176ms

  screenshot: audit/handshake.png

All checks passed.
