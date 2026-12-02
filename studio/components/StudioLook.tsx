import type {LayoutProps} from 'sanity'
import {createGlobalStyle} from 'styled-components'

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
    background: #002885 !important;
    box-shadow: inset 0 -3px 0 #001c5e !important;
  }
  [data-testid="action-publish"]:not([data-ui="MenuItem"]):not([data-disabled="true"]):not(:disabled) * {
    color: #ffffff !important;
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

  /* The Pieces gallery: three across on a phone; list rows tall enough to tap. */
  @media (max-width: 600px) {
    .pieces-grid {
      grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
    }
  }
  @media (pointer: coarse) {
    .pieces-row {
      min-height: 44px;
    }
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
  return (
    <>
      <HouseStyle />
      {props.renderDefault(props)}
    </>
  )
}
