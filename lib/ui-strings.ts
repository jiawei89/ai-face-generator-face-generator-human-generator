// The site's UI strings, by key, in the page's language. Client tools receive
// these as props (uiStringsFor(language)); a client component never imports
// lib/site-config. Strings the site's own code writes for a visitor — tool
// labels, states, errors, aria-labels, the chrome's words — come from here.

const en = {
  // chrome
  skipToContent: "Skip to content",
  menuOpen: "Menu",
  menuClose: "Close",
  faqTitle: "Frequently asked questions",

  // face generator tool (shared by both routes)
  toolLabel: "Face generator",
  randomToolLabel: "Random face generator",
  fieldSex: "Sex",
  fieldAge: "Age",
  fieldEthnicity: "Ethnicity (skin tone range)",
  fieldEmotion: "Emotion",
  fieldGlasses: "Glasses",
  fieldHair: "Hair",
  optAny: "Any",
  optFemale: "Female",
  optMale: "Male",
  optYoung: "Young",
  optMiddle: "Middle-aged",
  optOld: "Old",
  optLight: "Light",
  optMedium: "Medium",
  optDark: "Dark",
  optNeutral: "Neutral",
  optSmiling: "Smiling",
  optSad: "Sad",
  optAngry: "Angry",
  optNoGlasses: "No glasses",
  optGlasses: "Glasses",
  optShort: "Short",
  optLong: "Long",
  optBald: "Bald",
  generate: "Generate face",
  generateRandom: "Generate random face",
  again: "Another face",
  randomTrait: "Random face",
  download: "Download PNG",
  seedChip: "seed {seed}",
  silhouetteAlt: "Preview area — no face generated yet",
  canvasAlt: "Generated synthetic portrait",
  progressModel:
    "Loading the face model from this site · {pct}% · about {mb} MB, first time only",
  progressEngine: "Preparing the render engine…",
  progressRender: "Rendering your face…",
  working: "Working…",
  errorDownload:
    "The face model could not be downloaded. Check your connection and try again.",
  errorEngine:
    "The face engine could not start in this browser. Try a current version of Chrome, Edge, Firefox or Safari.",
  errorRender:
    "This seed could not be rendered. Try again with a new face.",
  retry: "Try again",
  freeLine:
    "Free: watermark-free 512px PNG downloads, no sign-up — paid plans add higher resolution and batch downloads.",
  moreOptions: "More options",
  seedLabel: "Reuse a seed",
  makeExact: "Render this seed",
  pngLabel: "512px PNG",
  jsonSummary: "Result data (JSON)",

  // export-moment offer card (result view, beside the download; never blocks it)
  exportOfferTitle: "Want HD faces and batch downloads?",
  exportOfferBullets: [
    "HD 2048px export — four times the free resolution",
    "Batch downloads: export a whole set of faces in one go",
  ],
  exportOfferButton: "Get Pro — $1 first month",
  exportOfferTerms: "then $9.99/month",
  exportOfferWorkaround:
    "The download you just used stays free and watermark-free — Pro only adds resolution and batch tools.",

  // pricing page (checkout is not connected at launch)
  billingMonthly: "Monthly",
  billingYearly: "Yearly",
  billingPeriodsLabel: "Billing period",
  plansPending:
    "Paid checkout is not connected yet, so paid plans cannot be bought at the moment. The generator itself stays free.",

  // contact form
  contactFormTitle: "Send a message",
  contactEmailLabel: "Your email",
  contactEmailHint: "Only used to reply to you.",
  contactMessageLabel: "Your message",
  contactMessageHint: "Say what it is about, and anything that helps us reproduce a problem.",
  contactSend: "Send message",
  contactSending: "Sending…",
  contactSent: "Message stored — thank you. We reply to the email you gave.",
  contactError: "The message could not be stored. Please try again in a moment.",
  contactMissing: "Add your email and a short message, then send again.",
} as const;

export type UiStrings = typeof en;
export type Language = "en";

export function uiStringsFor(_language: Language = "en"): UiStrings {
  return en;
}

/** The site's single language: every page passes uiStringsFor() down. */
export const siteLanguage: Language = "en";
