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

  /* The one heavy edge: Publish. */
  [data-testid="action-publish"] {
    box-shadow: inset 0 -3px 0 var(--card-fg-color) !important;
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
