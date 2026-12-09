# Room scope paste-in, links and real-weeks timeline: design

Status: awaiting Chris's approval. Nothing built.

## Intent

Chris writes each project's scope of work in his contract (Adobe Sign). The room should say the same things in the same words without him retyping them, show the project's real calendar weeks, and put the contract and payment links where the client looks. The contract stays the source of truth; Studio receives from it.

## Goals

1. **Paste scope into Studio.** One step per room: paste the contract's scope section; the app proposes the room's scope fields as an editable draft; Chris fixes anything inline and saves. Nothing reaches the client until he sends it (never auto-publish).
2. **Real-weeks timeline.** One project start date; each stage gets a planned week range ("Week 1", "Weeks 2 to 3"). The room shows numbered weeks with the real dates beside them ("Week 2 · Mar 9 to 15") and marks the current week.
3. **Overruns and early finishes are normal.** The plan is the plan; what actually happened wins on the page.
4. **Links in the room.** A Contract link that only the intended signer sees, and a Pay link everyone in the room sees.

## Non-goals

- No e-signing, no hosting terms, no amendment/re-sign flow. Adobe Sign stays.
- No prices, fees, royalty terms or hourly rates in the room or in Studio for now. Whether money appears at all is undecided.
- No payment portal (someday).
- No AI-based parsing of the contract.
- No fixed grid. A stage without weeks still shows in the list, just without a bar.

## Anti-goals

- Anything in the room that reads as watching or policing the client. (Chris rejected a "planning to use this elsewhere?" prompt as accusatory.)
- Silently rewriting his legal wording. Pasted text is carried across as written, never paraphrased.
- A contract link that anyone with the room link can open.

## Approaches considered

Timeline:
- A. Start and end date per stage. Flexible, most typing, does not match his contract (weeks, not dates).
- **B. One start date + week range per stage. Chosen.** Matches how the contract is written; real dates are computed; shifting the start moves everything.
- C. Text only. No real dates, no current-week marker.

Contract to room:
- A. Studio is the source, copy out to the contract. Rejected by Chris.
- **B. Paste from the contract into Studio. Chosen.** Paste proposes a draft, he edits it.
- C. Generate the whole contract from Studio. Heavy, duplicates Adobe Sign.

## Design

### Paste-in
- Input: plain text pasted from the contract (tables arrive as tab-separated rows).
- A rule-based splitter (no AI) recognizes these, from his current "Part II" layout:
  - the sentence saying only Final Deliverables are the product and the rest are process deliverables → process line (`scope_process_line`)
  - "Design Deliverables" bullets → deliverables (`scope_deliverables`)
  - the revisions bullet → revisions (`scope_revisions`), without any rate
  - the phase/week table → a suggested list of stages with week numbers and a one-line "what happens" from the Milestones row
  - everything it cannot place → an "Other scope notes" draft field, so no text is lost
- Money filter: any line containing `$`, "royalty", "addendum", "fee", "/hour" or "per hour" is withheld from the proposal and listed as "left out: money", visible only to Chris in the review.
- The result is an editable review screen. Chris corrects text, adds or removes proposed stages, and saves as a draft. A later paste updates the same draft; it never overwrites fields already sent without showing what changes.

### Timeline
- Room gets one `project_start` date (a Monday is not enforced; weeks count from that date).
- Each stage gets optional `plan_from_week` and `plan_to_week` and a one-line "what happens". Stage names, order and the current/done status already exist.
- The room draws numbered weeks with real date ranges, planned bars per stage, and highlights the current week.
- Actual dates win over the plan: a stage's `started_at` and `ended_at` (already stored) drive the drawn bar once they exist.
  - Finished early: the bar ends at its real end; later stages keep their plan until they start.
  - Running over: the bar extends past its planned end with a lighter fill, labelled in plain words ("a little past the plan"); the final week label grows with it. No alarm styling.
- Moving `project_start` shifts every planned stage; editing one stage's weeks affects only that stage.

### Links
- Room-wide `pay_url` (everyone sees a "Pay" button).
- Per-person `contract_url` on room people. Only that person sees a "Contract" button, and the URL is never included in any other person's view or the preview. Chris pastes the link he would email that signer.
- Both are optional; no link, no button. Plain button words.

### Copy and style
- Plain client wording, dummy simple (existing client-copy rule).
- Hard edges, 1px boxes, compact (existing interface-style rule).
- Studio gets quick inline editing on the review screen; no modal chains.

## Constraints

- Never auto-publish to clients; pasted draft stays internal until Send.
- Respect the existing update/stage model: stages remain the single list of phases; this adds fields, not a second timeline.
- Preview person cannot write; contract links never reach the preview person.
- Schema changes need a D1 migration file under `db/` (Chris runs it) and `db/rooms.sql` kept in step; tests extend the existing `scripts/test-rooms-*.mjs` pattern.
- Phone view for the timeline is out of scope (phone is a separate later project); it must not break the phone layout.

## Left to the builder

- Exact splitter heuristics and how it treats his table variants (fixtures from his real "Part II" sample).
- Exact timeline drawing, as long as it follows the rules above.
- Field names beyond those listed, and migration wording.

## Open for Chris (my calls, change any)

1. Weeks count from `project_start`; no Monday snapping.
2. Paste never replaces text already sent without a visible comparison.
3. Overrun wording: "a little past the plan" (placeholder; he can reword).
4. Money filter keeps those lines out entirely rather than hiding them behind a toggle.
