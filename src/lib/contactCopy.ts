/*
  Every word on the contact form and /contact is editable in Studio → Contact Form, and every one of those
  fields is optional. `copy()` is what makes both true at once: it takes the
  Studio value and the wording that is live today, and returns the fallback for
  anything blank.

  Blank, not just missing. `??` alone would leave a label rendering as an empty
  string the moment someone selected a box and hit delete - a form field with no
  visible name and no error anywhere, which is the sort of thing you only find
  out about from a visitor. Trimming to a fallback means a cleared box restores
  the original line rather than removing it.

  The document does not exist yet at the time of writing, so `form` is
  undefined and the form renders exactly as it did before.
*/
export const copy = (value: unknown, fallback: string) =>
  typeof value === 'string' && value.trim() ? value : fallback;

/** The top of /contact until it is changed in Pages. */
export const CONTACT_HEADING = "Let's Work Together";
export const CONTACT_INTRO = 'This 1-minute form is designed to help understand your business, and its compatibility for logo and brand design.';

/** Every other word of the form, as it is until changed in Studio (the contactForm document), step by step. One list for the site, Pages and the Site tab. */
export const FORM_WORDS = {
  // step 1
  step1Heading: 'Welcome!',
  step1Copy: "This form is designed to help understand your business, and its compatibility for logo and brand design. Let's get started.",
  nameLabel: 'Full name',
  emailLabel: 'Email address',
  companyLabel: 'Company / organisation',
  // step 2
  step2Heading: 'Your business',
  businessLabel: 'How would you describe your business?',
  businessHelp: 'Are you a startup, established business, getting ready, etc.',
  businessPlaceholder: 'The more detail, the better',
  goalsLabel: 'How can I help?',
  goalsHelp: "What are some goals you'd like to achieve for this project?",
  goalsPlaceholder: 'Describe the project',
  // step 3
  step3Heading: 'On a scale of 1 to 10, how serious are you about reaching your goals?',
  // step 4
  step4Heading: 'Logistics',
  timeframeLabel: "What's your timeframe?",
  timeframeHelp: 'Do you have a hard-set date you need it by?',
  budgetLabel: "What's the budget?",
  budgetHelp: '(Estimate)',
  budgetNotSureLabel: 'Not sure yet - want to discuss',
  foundViaLabel: "How'd you find me?",
  foundViaPlaceholder: 'Instagram, press, referral, etc.',
  // step 5
  step5Heading: "What's the best phone number to reach you?",
  step5Copy: '(This will only be used for a Discovery Call between the two of us.)',
  // buttons
  backLabel: '← Back',
  nextLabel: 'Next →',
  submitLabel: 'Submit →',
  // done
  doneHeading: 'Thanks for filling this out!',
  doneBody: "I'll get back to you soon.",
  doneSignature: '- Chris Rumeau, Rumeau Design Co',
} as const;
export type FormWord = keyof typeof FORM_WORDS;
export const FORM_STEPS: FormWord[][] = [
  ['step1Heading', 'step1Copy', 'nameLabel', 'emailLabel', 'companyLabel'],
  ['step2Heading', 'businessLabel', 'businessHelp', 'businessPlaceholder', 'goalsLabel', 'goalsHelp', 'goalsPlaceholder'],
  ['step3Heading'],
  ['step4Heading', 'timeframeLabel', 'timeframeHelp', 'budgetLabel', 'budgetHelp', 'budgetNotSureLabel', 'foundViaLabel', 'foundViaPlaceholder'],
  ['step5Heading', 'step5Copy'],
  ['backLabel', 'nextLabel', 'submitLabel'],
  ['doneHeading', 'doneBody', 'doneSignature'],
];
/** The form's words: Studio's, or today's where a box is empty. */
export const formWords = (form: any) => (field: FormWord): string => copy(form?.[field], FORM_WORDS[field]);
