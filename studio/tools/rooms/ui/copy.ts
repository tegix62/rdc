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
  bar: {
    edit: 'Edit',
    preview: 'Preview',
    send: 'Send to client',
    sendChanges: 'Send changes',
    sent: 'Sent',
  },
} as const
