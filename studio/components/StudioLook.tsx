import {useMemo} from 'react'
import type {LayoutProps} from 'sanity'
import {ThemeProvider, useRootTheme} from '@sanity/ui'
import {createGlobalStyle} from 'styled-components'
import {COLOR} from '../tools/look'

/*
  TIGHTER SPACING (Chris: "the designs use a lot of margins/padding where
  they don't need to"). Sanity UI takes every padding and gap from one scale
  in its theme; buildLegacyTheme can't set it, so it is swapped here for the
  whole Studio. Sanity's own: [0, 4, 8, 12, 20, 32, 52, 84, 136, 220]. The
  small steps barely move (a tap target stays a tap target; under a finger
  the min-heights below still apply); the big ones, between fields and
  around panes, lose about a third.
*/
const TIGHT_SPACE = [0, 4, 6, 9, 14, 22, 36, 60, 96, 160]

/*
  THE HOUSE LOOK, over Sanity UI (Studio stage 1).

  Chris's rules: square corners and 1px boxes; selection is one opaque 1px
  edge, never a translucent border and never a filled pill; the heavy bottom
  edge appears once, on Publish. Compact with a mouse, but under a finger
  (pointer: coarse) every control is at least 40px tall.

  These selectors reach into Sanity UI's markup (data-ui, data-testid), which
  is not a promised interface. After a Sanity upgrade, check corners, the
  selected list item and the Publish button, and adjust here.
*/
const HouseStyle = createGlobalStyle`
  /* Square corners everywhere, except the things that are round by nature. */
  *:not(:where([data-ui="Avatar"], [data-ui="Avatar"] *, [data-ui="Radio"], [data-ui="Radio"] *,
    [data-ui="Switch"], [data-ui="Switch"] *, [data-ui="Spinner"], [data-ui="Spinner"] *)) {
    border-radius: 0 !important;
  }

  /* Selected: one opaque 1px edge. */
  [data-ui="Card"][data-selected],
  [data-ui="Tab"][aria-selected="true"],
  [data-ui="Button"][aria-pressed="true"],
  [data-ui="MenuItem"][data-selected] {
    box-shadow: inset 0 0 0 1px var(--card-fg-color) !important;
  }

  /*
    Publish, readable at a glance (Chris: "its all some shade of grey so i
    can't really tell when i can and cant do smth"). Something to publish:
    solid navy, white words, and the one heavy edge in the Studio. Nothing to
    publish (or publishing blocked): pale and outlined, no heavy edge.
  */
  [data-testid="action-publish"]:not([data-ui="MenuItem"]):not([data-disabled="true"]):not(:disabled) {
    background: ${COLOR.navy} !important;
    box-shadow: inset 0 -3px 0 ${COLOR.navyDark} !important;
  }
  [data-testid="action-publish"]:not([data-ui="MenuItem"]):not([data-disabled="true"]):not(:disabled) * {
    color: ${COLOR.white} !important;
  }
  [data-testid="action-publish"]:not([data-ui="MenuItem"])[data-disabled="true"],
  [data-testid="action-publish"]:not([data-ui="MenuItem"]):disabled {
    background: transparent !important;
    box-shadow: inset 0 0 0 1px var(--card-border-color) !important;
    opacity: 0.55;
  }

  /* Keyboard focus wins over the two rules above, which would otherwise
     replace Sanity's focus ring (also a box-shadow). */
  [data-ui]:focus-visible {
    box-shadow: 0 0 0 1px var(--card-bg-color), 0 0 0 3px var(--card-focus-ring-color) !important;
  }

  /* Sanity's "+ Create" and search open its plain forms; with nothing to create the button would only stand there grey.
     Things are made and found in Pages and Pieces (lib/navTools.ts). */
  [data-testid="new-document-button"],
  [data-testid="studio-search"] {
    display: none !important;
  }

  /* The page builder on a touch screen: Sanity's grid, as one column, so it
     reads top to bottom (components/BlockMenu.tsx explains why). */
  @media (pointer: coarse) {
    .page-builder-input [data-ui="Grid"] {
      grid-template-columns: minmax(0, 1fr) !important;
    }
  }

  /*
    Phones: less margin inside margin (Chris: "opening menu into menu into
    menu, and you start to get more and more margin"). A dialog fills the
    screen with no outer frame, its content keeps a slim gutter, and the row
    editor drops its own box and puts each control's label above its choices.
  */
  @media (max-width: 600px) {
    [data-ui="Dialog"] {
      padding: 0 !important;
    }
    [data-ui="DialogContent"] > * {
      padding-left: 10px !important;
      padding-right: 10px !important;
    }
    [data-ui="DialogHeader"] {
      padding-left: 10px !important;
      padding-right: 6px !important;
    }
    .row-editor-card {
      padding: 0 !important;
      border: 0 !important;
      box-shadow: none !important;
    }
    .row-ctrl-label {
      width: 100% !important;
    }
  }

  /*
    Phones, Structure: the Publish bar stays at the foot of the screen. Sanity (6.25) makes every box around it one screen
    tall while the form runs on below, so the bar scrolled away with the first screen and lay over the fields. The boxes
    grow with the form instead. data-collapsed is Sanity's one-pane layout; a computer's panes scroll by themselves.
  */
  [data-ui="PaneLayout"][data-collapsed] :has([data-testid="pane-footer"]) {
    min-height: max-content !important;
  }

  /* Under a finger: room to tap, same look. */
  @media (pointer: coarse) {
    [data-ui="Button"],
    [data-ui="Tab"],
    [data-ui="MenuItem"],
    [data-ui="TextInput"] input,
    [data-ui="Select"] select,
    a[data-ui="Card"] {
      min-height: 40px;
    }
    /* The row editor's slot shapes: one line that scrolls, not a wall. */
    .row-slot-chips {
      flex-wrap: nowrap !important;
      overflow-x: auto;
    }
  }
`

export function StudioLook(props: LayoutProps) {
  const root = useRootTheme()
  const theme = useMemo(() => {
    const t: any = root.theme
    return {...t, space: TIGHT_SPACE, ...(t.v2 ? {v2: {...t.v2, space: TIGHT_SPACE}} : {})}
  }, [root.theme])
  return (
    <ThemeProvider theme={theme} scheme={root.scheme} tone={root.tone}>
      <HouseStyle />
      {props.renderDefault(props)}
    </ThemeProvider>
  )
}
