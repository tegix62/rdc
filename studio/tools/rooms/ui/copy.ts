/*
  Every word the phone shell says, in one place, so the voice of the tool can be changed
  here without touching the components (Chris plans a wording pass). No dots: no middle
  dot, ellipsis or arrow and check glyphs. Today's wording is kept for now.
*/
export const COPY = {
  common: {
    rooms: 'Rooms',
    loading: 'Loading',
    noRooms: 'No rooms yet',
    pickRoom: 'Pick a room, or make a new one',
  },
  home: {
    newRoom: 'New room',
    settings: 'Settings & templates',
    groupActive: 'Active',
    groupPitch: 'Pitches',
    groupClosed: 'Closed',
  },
  room: {
    back: 'Rooms',
  },
  blocks: {
    startsNewPage: 'Starts a new page',
    moveUp: 'Move up',
    moveDown: 'Move down',
    wording: 'Wording',
    closeWording: 'Close',
    remove: 'Remove',
    removeAgain: 'Tap again to remove',
    add: 'Add a block',
    emptyNotShown: 'Empty, not shown',
  },
  layout: {
    shuffle: 'Shuffle all layouts',
    grid: 'Grid',
    sets: 'Sets',
    gridSix: 'Grid: six columns',
    gridRail: 'Grid: rail',
    setsDealt: 'Sets: dealt',
    setsGrid: 'Sets: grid',
    setsCluster: 'Sets: cluster',
    setsGather: 'Sets: gather',
    setsGatherL: 'Sets: gather, lead left',
    setsGatherR: 'Sets: gather, lead right',
    tryAnother: 'Try another layout',
    keep: 'Keep this layout',
    kept: 'Kept',
    arrange: 'Arrange this page by hand',
    page: 'Page',
    of: 'of',
    previous: 'Previous page',
    next: 'Next page',
    onlyOne: 'This page only has one layout',
    madeByHand: 'Made by hand',
    backToAuto: 'Back to automatic',
  },
  bar: {
    edit: 'Edit',
    preview: 'Preview',
    send: 'Send to client',
    sendChanges: 'Send changes',
    sent: 'Sent',
  },
} as const
