# Lead Follow-up by Nifty Studio

Turn a list of leads into ready-to-send text and email drafts, with the most urgent follow-ups first.

**[Live site: nifty-lead-followup.pages.dev](https://nifty-lead-followup.pages.dev/)** · [Nifty Studio](https://niftystudio.pages.dev/)

[![A list of leads with the first lead's text message open](assets/screenshot.jpg)](https://nifty-lead-followup.pages.dev/)

## Features

- Reads a lead CSV or a connected Google Sheet.
- Drafts follow-up texts and emails from your lead list.
- Shows eight fictional sample leads so you can try it right away.
- Includes a Python command line version that produces the same drafts.

## Your own leads

See [sample_leads.csv](public/sample_leads.csv) for the expected columns. The Google Apps Script for collecting website form leads is in [tools/sheet-endpoint](tools/sheet-endpoint).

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

Built by Igor Lima for **[Nifty Studio](https://niftystudio.pages.dev/)**. [Get a fixed quote](https://niftystudio.pages.dev/#contact).
