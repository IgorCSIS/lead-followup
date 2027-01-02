# Lead Follow-up

[![Lead Follow-up by Lima Lane](assets/readme/banner.webp)](https://nifty-lead-followup.pages.dev/)

Open a list of leads, and each person gets a text and an email written for their job, with the most urgent on top. You read them, fix anything, and send.

**[Live site: nifty-lead-followup.pages.dev](https://nifty-lead-followup.pages.dev/)** · [Lima Lane](https://limalane.com/) · [Get a fixed quote](https://limalane.com/#contact)

## See it move

[![Lead Follow-up: Pick a lead, then switch between the text and the email.](assets/readme/scroll.webp)](assets/readme/scroll.mp4)

Pick a lead, then switch between the text and the email. [Watch it in full size](assets/readme/scroll.mp4).

## Screens

![A text draft, an email draft, and the phone version](assets/readme/screens.webp)

A text draft, the email for another lead, and the phone version.

## What it does

- Reads a lead CSV, pasted rows or a connected Google Sheet.
- Understands messy columns. "Cell" and "best number to reach you" both become the phone number.
- Puts the leads to answer today first.
- Never sends anything by itself, and never uploads your file.

## Your own leads

See [sample_leads.csv](public/sample_leads.csv) for the expected columns. The Google Apps Script for collecting website form leads is in [tools/sheet-endpoint](tools/sheet-endpoint).

## Two versions, same drafts

There is a browser version in TypeScript and a command line version in Python. `npm test` checks each one, then confirms that both write the same drafts.

## How to run

```bash
npm ci
npm run dev
npm test
npm run build

# Draft from the command line
python tools/lead_followup_drafter.py --csv leads.csv
```

## License

All rights reserved. See [LICENSE](LICENSE).

---

<a href="https://limalane.com/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/readme/logo-dark.svg">
    <img src="assets/readme/logo-light.svg" alt="Lima Lane" width="150">
  </picture>
</a>

Designed and built by Igor Lima in San Diego, California. [Get a fixed quote](https://limalane.com/#contact) or email [hello@limalane.com](mailto:hello@limalane.com).
