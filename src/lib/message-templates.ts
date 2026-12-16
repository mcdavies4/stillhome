// Ready-made messages for Admin → Messages. Each template sets the email subject and body,
// and the app notification title and text. Edit the text in the admin form before you send.
// Keep the wording to what Nolgic does: no delivery-time promises, no competitor names.

export type MessageTemplate = {
  id: string;
  name: string;
  subject: string;
  body: string;
  pushTitle: string;
  pushBody: string; // app notifications show about 140 characters
};

export const TEMPLATES: MessageTemplate[] = [
  {
    id: "new-in-app",
    name: "New in the Nolgic app",
    subject: "New in the Nolgic app",
    body: "We have a new update in the Nolgic app.\n\nOpen the app to see what has changed.\n\nThanks for using Nolgic.",
    pushTitle: "New in the Nolgic app",
    pushBody: "Open the app to see what has changed.",
  },
  {
    id: "bills-reminder",
    name: "Bills reminder",
    subject: "Pay a bill with Nolgic",
    body: "Electricity, DStv, GOtv, airtime and data are all on nolgic.com and in the app, paid in naira.\n\nYou can also pay a bill for someone back home from your phone.",
    pushTitle: "Pay a bill with Nolgic",
    pushBody: "Electricity, DStv, GOtv, airtime and data, paid in naira.",
  },
  {
    id: "thank-you",
    name: "Thank you",
    subject: "Thank you for using Nolgic",
    body: "Thank you for paying your bills with Nolgic.\n\nIf anything about a payment did not go as expected, reply to this email.",
    pushTitle: "Thank you from Nolgic",
    pushBody: "Thank you for using Nolgic.",
  },
  {
    id: "service-notice",
    name: "Service notice",
    subject: "A short notice from Nolgic",
    body: "We wanted to let you know about a change to the Nolgic service.\n\n[Replace this paragraph with the details before you send.]\n\nIf you have a question, reply to this email.",
    pushTitle: "A short notice from Nolgic",
    pushBody: "Open the email for details.",
  },
];

/** True while a template placeholder is still in the text, so it cannot be sent by mistake. */
export const hasPlaceholder = (s: string) => /\[replace[^\]]*\]/i.test(s);
