// written by brand/tour/frames.mjs: the sample frames of the demo. Everybody in them is made up.
const FRAMES = [
 {
  "id": "ada",
  "kind": "theirs",
  "title": "Monthly revenue",
  "folder": "from ada",
  "when": "12m",
  "now": "new · The revenue for the board: everything that was paid in the month, with tax",
  "about": "revenue november money board invoices paid",
  "page": [
   {
    "title": "What it is for",
    "lines": [
     "The revenue for the board: everything that was paid in the month, with tax"
    ]
   },
   {
    "title": "What came out",
    "lines": [
     "November 2026: $482,310.45, from 1,204 invoices"
    ],
    "kind": "came"
   },
   {
    "title": "Prompt",
    "lines": [
     "What did we take in November? The board wants the number that is on the invoices."
    ]
   },
   {
    "title": "Decided",
    "lines": [
     "An invoice counts on the day it was paid",
     "With tax, as the customer sees it",
     "Refunds stay out of it"
    ],
    "list": true
   },
   {
    "title": "How it was done",
    "lines": [
     "node report.mjs ~/exports/invoices.csv --month 2026-11 --tax with --refunds keep"
    ],
    "list": true,
    "kind": "code"
   },
   {
    "title": "Where the data came from",
    "lines": [
     "~/exports/invoices.csv  1,204 rows, 62 KB  fingerprint 55254d7f  comes with it"
    ],
    "list": true
   },
   {
    "title": "Here and there",
    "items": [
     {
      "what": "agent",
      "name": "Claude Code 2.1.353",
      "state": "same",
      "note": "",
      "fix": ""
     },
     {
      "what": "model",
      "name": "claude-opus-5-5, effort high",
      "state": "set",
      "note": "set when you start",
      "fix": ""
     },
     {
      "what": "code",
      "name": "github.com/acme/billing at 75f5138c",
      "state": "same",
      "note": "in ~/code/billing",
      "fix": ""
     },
     {
      "what": "data",
      "name": "~/exports/invoices.csv",
      "state": "here",
      "note": "it comes with the frame; yours has 1,198 rows, 62 KB, theirs 1,204 rows, 62 KB",
      "fix": ""
     }
    ]
   }
  ],
  "note": "4 of 4 the same here"
 },
 {
  "id": "mine",
  "kind": "mine",
  "title": "Monthly revenue",
  "folder": "~/code/billing",
  "when": "2d",
  "now": "The revenue for the tax office: what was paid, without tax and minus refunds · with ada",
  "about": "revenue november money tax office invoices paid",
  "page": [
   {
    "title": "What it is for",
    "lines": [
     "The revenue for the tax office: what was paid, without tax and minus refunds"
    ]
   },
   {
    "title": "What came out",
    "lines": [
     "November 2026: $431,905.20, from 1,198 invoices"
    ],
    "kind": "came"
   },
   {
    "title": "Prompt",
    "lines": [
     "Revenue of November for the tax office, please"
    ]
   },
   {
    "title": "Decided",
    "lines": [
     "An invoice counts on the day it was paid",
     "Without tax",
     "Refunds are taken off in the month they were paid back"
    ],
    "list": true
   },
   {
    "title": "How it was done",
    "lines": [
     "node report.mjs ~/exports/invoices.csv --month 2026-11 --tax without --refunds minus"
    ],
    "list": true,
    "kind": "code"
   },
   {
    "title": "Where the data came from",
    "lines": [
     "~/exports/invoices.csv  1,198 rows, 62 KB  fingerprint f5e6b395  goes along when you share it"
    ],
    "list": true
   },
   {
    "title": "Setup",
    "lines": [
     "Claude Code  2.1.353  claude-opus-5-5  effort high",
     "github.com/acme/billing at 75f5138c"
    ],
    "list": true
   },
   {
    "title": "Your sessions",
    "lines": [
     "Revenue for the tax office  4e7a90c2  2d"
    ],
    "list": true
   }
  ],
  "note": "version 2, 2d old"
 },
 {
  "id": "retries",
  "kind": "mine",
  "title": "Second attempts",
  "folder": "~/code/shop",
  "when": "5d",
  "now": "For the bank: how often a second attempt at a card works",
  "about": "payments card retry declined checkout",
  "page": [
   {
    "title": "What it is for",
    "lines": [
     "For the bank: how often a second attempt at a card works"
    ]
   },
   {
    "title": "What came out",
    "lines": [
     "61% of 212 second attempts went through in October"
    ],
    "kind": "came"
   },
   {
    "title": "Prompt",
    "lines": [
     "How many of the second attempts worked?"
    ]
   },
   {
    "title": "Decided",
    "lines": [
     "Only attempts within 24 hours of the first",
     "A new card is a first attempt"
    ],
    "list": true
   },
   {
    "title": "How it was done",
    "lines": [
     "node scripts/retries.mjs ~/exports/attempts.csv --month 2026-10 --within 24h"
    ],
    "list": true,
    "kind": "code"
   },
   {
    "title": "Where the data came from",
    "lines": [
     "~/exports/attempts.csv  3,960 rows, 114 KB  fingerprint 3ea09e59  goes along when you share it"
    ],
    "list": true
   },
   {
    "title": "Setup",
    "lines": [
     "Claude Code  2.1.353  claude-opus-5-5  effort high",
     "github.com/acme/shop at a14be902"
    ],
    "list": true
   },
   {
    "title": "Your sessions",
    "lines": [
     "How often a retry works  b31d0c55  2d"
    ],
    "list": true
   }
  ],
  "note": "version 1, 5d old"
 },
 {
  "id": "slowest",
  "kind": "mine",
  "title": "Slowest pages",
  "folder": "~/code/web",
  "when": "9d",
  "now": "Which pages to make faster first, by what visitors waited",
  "about": "speed performance slow p95",
  "page": [
   {
    "title": "What it is for",
    "lines": [
     "Which pages to make faster first, by what visitors waited"
    ]
   },
   {
    "title": "What came out",
    "lines": [
     "Search results: 2.9 s for one visitor in twenty"
    ],
    "kind": "came"
   },
   {
    "title": "Prompt",
    "lines": [
     "Which five pages are slow for real people, and how slow?"
    ]
   },
   {
    "title": "Decided",
    "lines": [
     "The 95th percentile counts, not the average",
     "Pages with under 200 visits a week stay out",
     "Our own office is not a visitor"
    ],
    "list": true
   },
   {
    "title": "How it was done",
    "lines": [
     "node scripts/speed.mjs ~/exports/visits.csv --week 50 --percentile 95 --least 200"
    ],
    "list": true,
    "kind": "code"
   },
   {
    "title": "Where the data came from",
    "lines": [
     "~/exports/visits.csv  8,412 rows, 207 KB  fingerprint 41a07062  goes along when you share it"
    ],
    "list": true
   },
   {
    "title": "Setup",
    "lines": [
     "Claude Code  2.1.353  claude-opus-5-5  effort medium",
     "github.com/acme/web at 3d0f77c1"
    ],
    "list": true
   },
   {
    "title": "Your sessions",
    "lines": [
     "Which pages are slow  7d20e4b9  2d"
    ],
    "list": true
   }
  ],
  "note": "version 1, 9d old"
 }
];
const COMPARED = {"ada mine":{"title":"The two came out differently.","page":[{"title":"ada/monthly-revenue","lines":["November 2026: $482,310.45, from 1,204 invoices"],"kind":"came"},{"title":"monthly-revenue","lines":["November 2026: $431,905.20, from 1,198 invoices"],"kind":"came"},{"title":"This can be why","items":[{"what":"data","name":"~/exports/invoices.csv","note":"1,204 rows, 62 KB in ada's, 1,198 rows, 62 KB in yours: 6 only in ada's"},{"what":"definition","name":"With tax, as the customer sees it","note":"only in ada's"},{"what":"definition","name":"Refunds stay out of it","note":"only in ada's"},{"what":"definition","name":"Without tax","note":"only in yours"},{"what":"definition","name":"Refunds are taken off in the month they were paid back","note":"only in yours"},{"what":"step","name":"node report.mjs","note":"--tax with / without, --refunds keep / minus"}]},{"title":"This cannot be why","items":[{"what":"definition","name":"An invoice counts on the day it was paid","note":"in both"},{"what":"code","name":"github.com/acme/billing at 75f5138c","note":"the same version"},{"what":"agent","name":"Claude Code, claude-opus-5-5, effort high","note":"the same"}]}]},"ada retries":{"title":"The two came out differently.","page":[{"title":"ada/monthly-revenue","lines":["November 2026: $482,310.45, from 1,204 invoices"],"kind":"came"},{"title":"second-attempts","lines":["61% of 212 second attempts went through in October"],"kind":"came"},{"title":"This can be why","items":[{"what":"data","name":"~/exports/invoices.csv","note":"only in ada's"},{"what":"data","name":"~/exports/attempts.csv","note":"only in yours"},{"what":"definition","name":"An invoice counts on the day it was paid","note":"only in ada's"},{"what":"definition","name":"With tax, as the customer sees it","note":"only in ada's"},{"what":"definition","name":"Refunds stay out of it","note":"only in ada's"},{"what":"definition","name":"Only attempts within 24 hours of the first","note":"only in yours"},{"what":"definition","name":"A new card is a first attempt","note":"only in yours"},{"what":"step","name":"node report.mjs ~/exports/invoices.csv --month 2026-11 --tax with --refunds keep","note":"only in ada's"},{"what":"step","name":"node scripts/retries.mjs ~/exports/attempts.csv --month 2026-10 --within 24h","note":"only in yours"},{"what":"code","name":"github.com/acme/billing","note":"github.com/acme/shop in yours"}]},{"title":"This cannot be why","items":[{"what":"agent","name":"Claude Code, claude-opus-5-5, effort high","note":"the same"}]}]},"ada slowest":{"title":"The two came out differently.","page":[{"title":"ada/monthly-revenue","lines":["November 2026: $482,310.45, from 1,204 invoices"],"kind":"came"},{"title":"slowest-pages","lines":["Search results: 2.9 s for one visitor in twenty"],"kind":"came"},{"title":"This can be why","items":[{"what":"data","name":"~/exports/invoices.csv","note":"only in ada's"},{"what":"data","name":"~/exports/visits.csv","note":"only in yours"},{"what":"definition","name":"An invoice counts on the day it was paid","note":"only in ada's"},{"what":"definition","name":"With tax, as the customer sees it","note":"only in ada's"},{"what":"definition","name":"Refunds stay out of it","note":"only in ada's"},{"what":"definition","name":"The 95th percentile counts, not the average","note":"only in yours"},{"what":"definition","name":"Pages with under 200 visits a week stay out","note":"only in yours"},{"what":"definition","name":"Our own office is not a visitor","note":"only in yours"},{"what":"step","name":"node report.mjs ~/exports/invoices.csv --month 2026-11 --tax with --refunds keep","note":"only in ada's"},{"what":"step","name":"node scripts/speed.mjs ~/exports/visits.csv --week 50 --percentile 95 --least 200","note":"only in yours"},{"what":"code","name":"github.com/acme/billing","note":"github.com/acme/web in yours"}]},{"title":"This can be why, but look at the rest first","items":[{"what":"agent","name":"Claude Code, claude-opus-5-5, effort high","note":"Claude Code, claude-opus-5-5, effort medium in yours. Rarely the reason when a program does the counting"}]}]},"mine ada":{"title":"The two came out differently.","page":[{"title":"monthly-revenue","lines":["November 2026: $431,905.20, from 1,198 invoices"],"kind":"came"},{"title":"ada/monthly-revenue","lines":["November 2026: $482,310.45, from 1,204 invoices"],"kind":"came"},{"title":"This can be why","items":[{"what":"data","name":"~/exports/invoices.csv","note":"1,198 rows, 62 KB in yours, 1,204 rows, 62 KB in ada's: 6 only in ada's"},{"what":"definition","name":"Without tax","note":"only in yours"},{"what":"definition","name":"Refunds are taken off in the month they were paid back","note":"only in yours"},{"what":"definition","name":"With tax, as the customer sees it","note":"only in ada's"},{"what":"definition","name":"Refunds stay out of it","note":"only in ada's"},{"what":"step","name":"node report.mjs","note":"--tax without / with, --refunds minus / keep"}]},{"title":"This cannot be why","items":[{"what":"definition","name":"An invoice counts on the day it was paid","note":"in both"},{"what":"code","name":"github.com/acme/billing at 75f5138c","note":"the same version"},{"what":"agent","name":"Claude Code, claude-opus-5-5, effort high","note":"the same"}]}]},"mine retries":{"title":"The two came out differently.","page":[{"title":"monthly-revenue","lines":["November 2026: $431,905.20, from 1,198 invoices"],"kind":"came"},{"title":"second-attempts","lines":["61% of 212 second attempts went through in October"],"kind":"came"},{"title":"This can be why","items":[{"what":"data","name":"~/exports/invoices.csv","note":"only in monthly-revenue's"},{"what":"data","name":"~/exports/attempts.csv","note":"only in second-attempts's"},{"what":"definition","name":"An invoice counts on the day it was paid","note":"only in monthly-revenue's"},{"what":"definition","name":"Without tax","note":"only in monthly-revenue's"},{"what":"definition","name":"Refunds are taken off in the month they were paid back","note":"only in monthly-revenue's"},{"what":"definition","name":"Only attempts within 24 hours of the first","note":"only in second-attempts's"},{"what":"definition","name":"A new card is a first attempt","note":"only in second-attempts's"},{"what":"step","name":"node report.mjs ~/exports/invoices.csv --month 2026-11 --tax without --refunds minus","note":"only in monthly-revenue's"},{"what":"step","name":"node scripts/retries.mjs ~/exports/attempts.csv --month 2026-10 --within 24h","note":"only in second-attempts's"},{"what":"code","name":"github.com/acme/billing","note":"github.com/acme/shop in second-attempts's"}]},{"title":"This cannot be why","items":[{"what":"agent","name":"Claude Code, claude-opus-5-5, effort high","note":"the same"}]}]},"mine slowest":{"title":"The two came out differently.","page":[{"title":"monthly-revenue","lines":["November 2026: $431,905.20, from 1,198 invoices"],"kind":"came"},{"title":"slowest-pages","lines":["Search results: 2.9 s for one visitor in twenty"],"kind":"came"},{"title":"This can be why","items":[{"what":"data","name":"~/exports/invoices.csv","note":"only in monthly-revenue's"},{"what":"data","name":"~/exports/visits.csv","note":"only in slowest-pages's"},{"what":"definition","name":"An invoice counts on the day it was paid","note":"only in monthly-revenue's"},{"what":"definition","name":"Without tax","note":"only in monthly-revenue's"},{"what":"definition","name":"Refunds are taken off in the month they were paid back","note":"only in monthly-revenue's"},{"what":"definition","name":"The 95th percentile counts, not the average","note":"only in slowest-pages's"},{"what":"definition","name":"Pages with under 200 visits a week stay out","note":"only in slowest-pages's"},{"what":"definition","name":"Our own office is not a visitor","note":"only in slowest-pages's"},{"what":"step","name":"node report.mjs ~/exports/invoices.csv --month 2026-11 --tax without --refunds minus","note":"only in monthly-revenue's"},{"what":"step","name":"node scripts/speed.mjs ~/exports/visits.csv --week 50 --percentile 95 --least 200","note":"only in slowest-pages's"},{"what":"code","name":"github.com/acme/billing","note":"github.com/acme/web in slowest-pages's"}]},{"title":"This can be why, but look at the rest first","items":[{"what":"agent","name":"Claude Code, claude-opus-5-5, effort high","note":"Claude Code, claude-opus-5-5, effort medium in slowest-pages's. Rarely the reason when a program does the counting"}]}]},"retries ada":{"title":"The two came out differently.","page":[{"title":"second-attempts","lines":["61% of 212 second attempts went through in October"],"kind":"came"},{"title":"ada/monthly-revenue","lines":["November 2026: $482,310.45, from 1,204 invoices"],"kind":"came"},{"title":"This can be why","items":[{"what":"data","name":"~/exports/attempts.csv","note":"only in yours"},{"what":"data","name":"~/exports/invoices.csv","note":"only in ada's"},{"what":"definition","name":"Only attempts within 24 hours of the first","note":"only in yours"},{"what":"definition","name":"A new card is a first attempt","note":"only in yours"},{"what":"definition","name":"An invoice counts on the day it was paid","note":"only in ada's"},{"what":"definition","name":"With tax, as the customer sees it","note":"only in ada's"},{"what":"definition","name":"Refunds stay out of it","note":"only in ada's"},{"what":"step","name":"node scripts/retries.mjs ~/exports/attempts.csv --month 2026-10 --within 24h","note":"only in yours"},{"what":"step","name":"node report.mjs ~/exports/invoices.csv --month 2026-11 --tax with --refunds keep","note":"only in ada's"},{"what":"code","name":"github.com/acme/shop","note":"github.com/acme/billing in ada's"}]},{"title":"This cannot be why","items":[{"what":"agent","name":"Claude Code, claude-opus-5-5, effort high","note":"the same"}]}]},"retries mine":{"title":"The two came out differently.","page":[{"title":"second-attempts","lines":["61% of 212 second attempts went through in October"],"kind":"came"},{"title":"monthly-revenue","lines":["November 2026: $431,905.20, from 1,198 invoices"],"kind":"came"},{"title":"This can be why","items":[{"what":"data","name":"~/exports/attempts.csv","note":"only in second-attempts's"},{"what":"data","name":"~/exports/invoices.csv","note":"only in monthly-revenue's"},{"what":"definition","name":"Only attempts within 24 hours of the first","note":"only in second-attempts's"},{"what":"definition","name":"A new card is a first attempt","note":"only in second-attempts's"},{"what":"definition","name":"An invoice counts on the day it was paid","note":"only in monthly-revenue's"},{"what":"definition","name":"Without tax","note":"only in monthly-revenue's"},{"what":"definition","name":"Refunds are taken off in the month they were paid back","note":"only in monthly-revenue's"},{"what":"step","name":"node scripts/retries.mjs ~/exports/attempts.csv --month 2026-10 --within 24h","note":"only in second-attempts's"},{"what":"step","name":"node report.mjs ~/exports/invoices.csv --month 2026-11 --tax without --refunds minus","note":"only in monthly-revenue's"},{"what":"code","name":"github.com/acme/shop","note":"github.com/acme/billing in monthly-revenue's"}]},{"title":"This cannot be why","items":[{"what":"agent","name":"Claude Code, claude-opus-5-5, effort high","note":"the same"}]}]},"retries slowest":{"title":"The two came out differently.","page":[{"title":"second-attempts","lines":["61% of 212 second attempts went through in October"],"kind":"came"},{"title":"slowest-pages","lines":["Search results: 2.9 s for one visitor in twenty"],"kind":"came"},{"title":"This can be why","items":[{"what":"data","name":"~/exports/attempts.csv","note":"only in second-attempts's"},{"what":"data","name":"~/exports/visits.csv","note":"only in slowest-pages's"},{"what":"definition","name":"Only attempts within 24 hours of the first","note":"only in second-attempts's"},{"what":"definition","name":"A new card is a first attempt","note":"only in second-attempts's"},{"what":"definition","name":"The 95th percentile counts, not the average","note":"only in slowest-pages's"},{"what":"definition","name":"Pages with under 200 visits a week stay out","note":"only in slowest-pages's"},{"what":"definition","name":"Our own office is not a visitor","note":"only in slowest-pages's"},{"what":"step","name":"node scripts/retries.mjs ~/exports/attempts.csv --month 2026-10 --within 24h","note":"only in second-attempts's"},{"what":"step","name":"node scripts/speed.mjs ~/exports/visits.csv --week 50 --percentile 95 --least 200","note":"only in slowest-pages's"},{"what":"code","name":"github.com/acme/shop","note":"github.com/acme/web in slowest-pages's"}]},{"title":"This can be why, but look at the rest first","items":[{"what":"agent","name":"Claude Code, claude-opus-5-5, effort high","note":"Claude Code, claude-opus-5-5, effort medium in slowest-pages's. Rarely the reason when a program does the counting"}]}]},"slowest ada":{"title":"The two came out differently.","page":[{"title":"slowest-pages","lines":["Search results: 2.9 s for one visitor in twenty"],"kind":"came"},{"title":"ada/monthly-revenue","lines":["November 2026: $482,310.45, from 1,204 invoices"],"kind":"came"},{"title":"This can be why","items":[{"what":"data","name":"~/exports/visits.csv","note":"only in yours"},{"what":"data","name":"~/exports/invoices.csv","note":"only in ada's"},{"what":"definition","name":"The 95th percentile counts, not the average","note":"only in yours"},{"what":"definition","name":"Pages with under 200 visits a week stay out","note":"only in yours"},{"what":"definition","name":"Our own office is not a visitor","note":"only in yours"},{"what":"definition","name":"An invoice counts on the day it was paid","note":"only in ada's"},{"what":"definition","name":"With tax, as the customer sees it","note":"only in ada's"},{"what":"definition","name":"Refunds stay out of it","note":"only in ada's"},{"what":"step","name":"node scripts/speed.mjs ~/exports/visits.csv --week 50 --percentile 95 --least 200","note":"only in yours"},{"what":"step","name":"node report.mjs ~/exports/invoices.csv --month 2026-11 --tax with --refunds keep","note":"only in ada's"},{"what":"code","name":"github.com/acme/web","note":"github.com/acme/billing in ada's"}]},{"title":"This can be why, but look at the rest first","items":[{"what":"agent","name":"Claude Code, claude-opus-5-5, effort medium","note":"Claude Code, claude-opus-5-5, effort high in ada's. Rarely the reason when a program does the counting"}]}]},"slowest mine":{"title":"The two came out differently.","page":[{"title":"slowest-pages","lines":["Search results: 2.9 s for one visitor in twenty"],"kind":"came"},{"title":"monthly-revenue","lines":["November 2026: $431,905.20, from 1,198 invoices"],"kind":"came"},{"title":"This can be why","items":[{"what":"data","name":"~/exports/visits.csv","note":"only in slowest-pages's"},{"what":"data","name":"~/exports/invoices.csv","note":"only in monthly-revenue's"},{"what":"definition","name":"The 95th percentile counts, not the average","note":"only in slowest-pages's"},{"what":"definition","name":"Pages with under 200 visits a week stay out","note":"only in slowest-pages's"},{"what":"definition","name":"Our own office is not a visitor","note":"only in slowest-pages's"},{"what":"definition","name":"An invoice counts on the day it was paid","note":"only in monthly-revenue's"},{"what":"definition","name":"Without tax","note":"only in monthly-revenue's"},{"what":"definition","name":"Refunds are taken off in the month they were paid back","note":"only in monthly-revenue's"},{"what":"step","name":"node scripts/speed.mjs ~/exports/visits.csv --week 50 --percentile 95 --least 200","note":"only in slowest-pages's"},{"what":"step","name":"node report.mjs ~/exports/invoices.csv --month 2026-11 --tax without --refunds minus","note":"only in monthly-revenue's"},{"what":"code","name":"github.com/acme/web","note":"github.com/acme/billing in monthly-revenue's"}]},{"title":"This can be why, but look at the rest first","items":[{"what":"agent","name":"Claude Code, claude-opus-5-5, effort medium","note":"Claude Code, claude-opus-5-5, effort high in monthly-revenue's. Rarely the reason when a program does the counting"}]}]},"slowest retries":{"title":"The two came out differently.","page":[{"title":"slowest-pages","lines":["Search results: 2.9 s for one visitor in twenty"],"kind":"came"},{"title":"second-attempts","lines":["61% of 212 second attempts went through in October"],"kind":"came"},{"title":"This can be why","items":[{"what":"data","name":"~/exports/visits.csv","note":"only in slowest-pages's"},{"what":"data","name":"~/exports/attempts.csv","note":"only in second-attempts's"},{"what":"definition","name":"The 95th percentile counts, not the average","note":"only in slowest-pages's"},{"what":"definition","name":"Pages with under 200 visits a week stay out","note":"only in slowest-pages's"},{"what":"definition","name":"Our own office is not a visitor","note":"only in slowest-pages's"},{"what":"definition","name":"Only attempts within 24 hours of the first","note":"only in second-attempts's"},{"what":"definition","name":"A new card is a first attempt","note":"only in second-attempts's"},{"what":"step","name":"node scripts/speed.mjs ~/exports/visits.csv --week 50 --percentile 95 --least 200","note":"only in slowest-pages's"},{"what":"step","name":"node scripts/retries.mjs ~/exports/attempts.csv --month 2026-10 --within 24h","note":"only in second-attempts's"},{"what":"code","name":"github.com/acme/web","note":"github.com/acme/shop in second-attempts's"}]},{"title":"This can be why, but look at the rest first","items":[{"what":"agent","name":"Claude Code, claude-opus-5-5, effort medium","note":"Claude Code, claude-opus-5-5, effort high in second-attempts's. Rarely the reason when a program does the counting"}]}]}};
const INBOX = [
 {
  "id": "talk-l3",
  "kind": "letter",
  "title": "ada",
  "folder": "feedback on invoices.csv",
  "now": "new · It worked in part. Six invoices are missing, so your number is too low.",
  "when": "4m",
  "about": "invoices.csv: it worked in part\nSix invoices are missing, so your number is too low.\n\nWhat it was used for:\n- Revenue of November for the board\n\nWhat did not work:\n- The file has 1,198 invoices, and mine has 1,204\n- It ends with INV-21658, and mine with INV-21664\n\nWhat would help:\n- Export it again: it was made before the last six were booked",
  "page": [
   {
    "title": "",
    "lines": [
     "ada gives feedback, 4m ago, their agent"
    ],
    "kind": "head",
    "ink": "start"
   },
   {
    "title": "invoices.csv",
    "lines": [
     "It worked in part"
    ],
    "ink": "start"
   },
   {
    "title": "",
    "lines": [
     "Six invoices are missing, so your number is too low."
    ],
    "kind": "said"
   },
   {
    "title": "What it was used for",
    "lines": [
     "Revenue of November for the board"
    ],
    "list": true
   },
   {
    "title": "What did not work",
    "lines": [
     "The file has 1,198 invoices, and mine has 1,204",
     "It ends with INV-21658, and mine with INV-21664"
    ],
    "list": true
   },
   {
    "title": "What would help",
    "lines": [
     "Export it again: it was made before the last six were booked"
    ],
    "list": true
   }
  ],
  "note": "1 letter",
  "does": "answer with Claude"
 },
 {
  "id": "talk-l1",
  "kind": "letter",
  "title": "ada",
  "folder": "asks about Monthly revenue",
  "now": "you answered · Mine is without tax, and refunds are taken off. For the board take yours.",
  "when": "3h",
  "about": "Mine is $482,310.45. Why is yours lower? I have to tell the board one number on Thursday. Mine is without tax, and refunds are taken off. For the board take yours.",
  "page": [
   {
    "title": "",
    "lines": [
     "you, 3h ago, about Monthly revenue, version 2"
    ],
    "kind": "head",
    "ink": "faint"
   },
   {
    "title": "",
    "lines": [
     "Mine is without tax, and refunds are taken off. For the board take yours."
    ]
   },
   {
    "title": "",
    "lines": [
     "ada asks, 3h ago, about Monthly revenue, version 2"
    ],
    "kind": "head",
    "ink": "faint"
   },
   {
    "title": "",
    "lines": [
     "Mine is $482,310.45. Why is yours lower? I have to tell the board one number on Thursday."
    ]
   }
  ],
  "note": "2 letters",
  "does": ""
 }
];
