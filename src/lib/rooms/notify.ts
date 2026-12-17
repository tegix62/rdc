/*
  EMAIL TO CHRIS WHEN A CLIENT DOES SOMETHING IN A ROOM.

  Same Resend account and from-address rule as functions/api/contact.ts
  (CONTACT_FROM_EMAIL, else Resend's shared onboarding address). Best
  effort: a failed email never fails the client's request. The room link in
  the email carries no token - Chris opens rooms from Studio, not by link.
*/
export type RoomEvent = {
  type: 'room-opened' | 'phase-opened' | 'note' | 'confirmed' | 'referral' | 'feedback' | 'answered' | 'picks';
  company: string;
  slug: string;
  person: string;
  phase?: string;
  body?: string;
  itemNumbers?: number[];
  answer?: 'yes' | 'no';
};

export type NotifyEnv = {RESEND_API_KEY?: string; CONTACT_NOTIFY_EMAIL?: string; CONTACT_FROM_EMAIL?: string};

export function subjectFor(e: RoomEvent): string {
  const what = {
    'room-opened': `${e.person} opened the room`,
    'phase-opened': `${e.person} opened ${e.phase ?? 'a new phase'}`,
    note: `new note from ${e.person}`,
    confirmed: `${e.person} confirmed a decision`,
    referral: `referral from ${e.person}`,
    feedback: `private feedback from ${e.person}`,
    picks: `${e.person} sent their picks`,
    answered: e.answer ? `${e.person} answered ${e.answer === 'yes' ? 'yes' : 'no'}` : `${e.person} took back their answer`,
  }[e.type];
  return `${e.company}: ${what}`;
}

export async function notifyChris(deps: {fetch: typeof fetch; env: NotifyEnv}, event: RoomEvent): Promise<void> {
  const {env} = deps;
  if (!env.RESEND_API_KEY || !env.CONTACT_NOTIFY_EMAIL) return;
  const lines = [
    event.body ? event.body : '',
    event.itemNumbers?.length ? `Items: ${event.itemNumbers.map((n) => `#${n}`).join(', ')}` : '',
    `https://rumeaudesign.co/for/${event.slug}`,
  ].filter(Boolean);
  try {
    await deps.fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json'},
      body: JSON.stringify({
        from: env.CONTACT_FROM_EMAIL?.trim() || 'Rumeau Design Co site <onboarding@resend.dev>',
        to: env.CONTACT_NOTIFY_EMAIL,
        subject: subjectFor(event),
        text: lines.join('\n\n'),
      }),
    });
  } catch {
    // Best effort, see above.
  }
}

/** The client's own link, sent to the address Chris entered for them (the "email me my link" page). Best effort. */
export async function sendLinkEmail(deps: {fetch: typeof fetch; env: NotifyEnv}, to: {email: string; name: string}, company: string, link: string): Promise<void> {
  const {env} = deps;
  if (!env.RESEND_API_KEY) return;
  try {
    await deps.fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json'},
      body: JSON.stringify({
        from: env.CONTACT_FROM_EMAIL?.trim() || 'Rumeau Design Co site <onboarding@resend.dev>',
        to: to.email,
        subject: `Your link to the ${company} room`,
        text: `Hi ${to.name},\n\nHere is your link to the ${company} room:\n\n${link}\n\nIt is yours alone: please don't forward it. You can open it again whenever you like.\n\nRumeau Design Co`,
      }),
    });
  } catch {
    // Best effort.
  }
}
