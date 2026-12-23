// written by brand/tour/server.mjs: two people and their server after each step, from the real program. In use on the page and in the demo
const SHARED = [
 {
  "name": "Start",
  "says": "Ben starts a server on his computer, with one command. It keeps its things in one folder.",
  "ben": {
   "on": 0,
   "rows": [
    {
     "id": "server",
     "title": "192.168.1.20:4620",
     "folder": "yours",
     "when": "on",
     "now": "you are ben, and nobody else is there yet",
     "does": ""
    },
    {
     "id": "you",
     "title": "ben, you",
     "folder": "",
     "when": "",
     "now": "0 frames shared · 0.0 of 200 MB · 1 computer",
     "does": ""
    },
    {
     "id": "invite",
     "title": "Invite somebody",
     "folder": "",
     "when": "",
     "now": "a link for one person, once, for 7 days",
     "does": "copy a link"
    }
   ]
  },
  "ada": {
   "on": 0,
   "rows": [
    {
     "id": "server",
     "title": "A server",
     "folder": "",
     "when": "",
     "now": "needs a server, which this computer can be",
     "does": "start a server"
    }
   ]
  },
  "disk": [
   {
    "id": "user/ben",
    "what": "An account, ben",
    "note": "its keys, locked with a passphrase",
    "locked": "tzZz8RwUYSN9D9OEBp9aPoM606fGn50t8dxX3bsAH4ZHtlD5nWGBdRFCiFVMXJzOa1bI8Vxt9IfrnFi39vyu1FTSzrWd9k7-K9WxTH3_r2CIolFNm0NCYx784iorHGC2u1oFnyT8weL5ABYQiuEpWLhdelhj5WyvM6Rn5T96YUST0L-T_7tzKMUap_wF6fiCO52MIHjmmDv20hNEtQaI-m7PdVM2"
   }
  ]
 },
 {
  "name": "Invite",
  "says": "He copies a link for one person. Ada pastes it into the search of her panel.",
  "ben": {
   "on": 2,
   "rows": [
    {
     "id": "server",
     "title": "192.168.1.20:4620",
     "folder": "yours",
     "when": "on",
     "now": "you are ben, and nobody else is there yet",
     "does": ""
    },
    {
     "id": "you",
     "title": "ben, you",
     "folder": "",
     "when": "",
     "now": "0 frames shared · 0.0 of 200 MB · 1 computer",
     "does": ""
    },
    {
     "id": "invite",
     "title": "Invite somebody",
     "folder": "",
     "when": "",
     "now": "the link is copied: send it to one person",
     "does": "copy another link"
    }
   ]
  },
  "ada": {
   "q": "http://192.168.1.20:4620/i#KTdXPQvhIxxjOzz…",
   "on": 0,
   "rows": [
    {
     "id": "invitation",
     "title": "ben invites you",
     "folder": "192.168.1.20:4620",
     "when": "",
     "now": "a name and a passphrase, and you can share with ben",
     "does": "make your account"
    }
   ]
  },
  "disk": [
   {
    "id": "user/ben",
    "what": "An account, ben",
    "note": "its keys, locked with a passphrase",
    "locked": "tzZz8RwUYSN9D9OEBp9aPoM606fGn50t8dxX3bsAH4ZHtlD5nWGBdRFCiFVMXJzOa1bI8Vxt9IfrnFi39vyu1FTSzrWd9k7-K9WxTH3_r2CIolFNm0NCYx784iorHGC2u1oFnyT8weL5ABYQiuEpWLhdelhj5WyvM6Rn5T96YUST0L-T_7tzKMUap_wF6fiCO52MIHjmmDv20hNEtQaI-m7PdVM2"
   },
   {
    "id": "invite/d820515e5f4093db391b84c96b3fc56feac282591a94d279de7704349227b3e6",
    "what": "An invitation",
    "note": "a fingerprint of it, for 7 days",
    "locked": "d820515e5f4093db391b84c96b3fc56feac282591a94d279de7704349227b3e6"
   }
  ]
 },
 {
  "name": "Join",
  "says": "The link proves to each of them which key is that of the other, so nobody compares anything.",
  "ben": {
   "on": 3,
   "rows": [
    {
     "id": "server",
     "title": "192.168.1.20:4620",
     "folder": "yours",
     "when": "on",
     "now": "you are ben, with ada",
     "does": ""
    },
    {
     "id": "you",
     "title": "ben, you",
     "folder": "",
     "when": "",
     "now": "0 frames shared · 0.0 of 200 MB · 1 computer",
     "does": ""
    },
    {
     "id": "invite",
     "title": "Invite somebody",
     "folder": "",
     "when": "",
     "now": "a link for one person, once, for 7 days",
     "does": "copy a link"
    },
    {
     "id": "person-ada",
     "title": "ada",
     "folder": "sure, by invitation",
     "when": "1m",
     "now": "has joined",
     "does": "write to ada"
    },
    {
     "id": "lend",
     "title": "Let somebody read a file here",
     "folder": "",
     "when": "",
     "now": "only to read, and it stays on this computer",
     "does": "choose the file"
    },
    {
     "id": "newkey",
     "title": "Add a key to the server",
     "folder": "",
     "when": "",
     "now": "for a source in the cloud, and nobody gets it",
     "does": "type it"
    }
   ]
  },
  "ada": {
   "on": 3,
   "rows": [
    {
     "id": "server",
     "title": "192.168.1.20:4620",
     "folder": "",
     "when": "on",
     "now": "you are ada, with ben",
     "does": ""
    },
    {
     "id": "you",
     "title": "ada, you",
     "folder": "",
     "when": "",
     "now": "0 frames shared · 0.0 of 200 MB · 1 computer",
     "does": ""
    },
    {
     "id": "invite",
     "title": "Invite somebody",
     "folder": "",
     "when": "",
     "now": "a link for one person, once, for 7 days",
     "does": "copy a link"
    },
    {
     "id": "person-ben",
     "title": "ben",
     "folder": "sure, by invitation",
     "when": "1m",
     "now": "nothing shared yet",
     "does": "write to ben"
    }
   ]
  },
  "disk": [
   {
    "id": "user/ada",
    "what": "An account, ada",
    "note": "its keys, locked with a passphrase",
    "locked": "suy56qkPJuf0oIv-2Lsfyg2xWW2yv7S7xrhIdq-2jTWa_XKp2ENz5ZXBH_OcKWNV-G8_Gm4Wjd6Mc3diaz8uA4wB55Vz_Iefw-N9WJ5Q_PxUev0Jq5W5DCt61e3PT3XFurCA8Gr5mNQOnpuZxnvVLbH1I0pLAt651EDMkStVVC9Iy1muV3L79Oc8yu8t_AKW_x_ROc5GZlXxVg_MgV-bMvVsKqIG"
   },
   {
    "id": "user/ben",
    "what": "An account, ben",
    "note": "its keys, locked with a passphrase",
    "locked": "tzZz8RwUYSN9D9OEBp9aPoM606fGn50t8dxX3bsAH4ZHtlD5nWGBdRFCiFVMXJzOa1bI8Vxt9IfrnFi39vyu1FTSzrWd9k7-K9WxTH3_r2CIolFNm0NCYx784iorHGC2u1oFnyT8weL5ABYQiuEpWLhdelhj5WyvM6Rn5T96YUST0L-T_7tzKMUap_wF6fiCO52MIHjmmDv20hNEtQaI-m7PdVM2"
   }
  ]
 },
 {
  "name": "Share",
  "says": "Ada shares how she got to her number. It is locked on her computer, for Ben. The server sees who, for whom, and how big.",
  "ben": {
   "on": 4,
   "rows": [
    {
     "id": "server",
     "title": "192.168.1.20:4620",
     "folder": "yours",
     "when": "on",
     "now": "you are ben, with ada",
     "does": ""
    },
    {
     "id": "you",
     "title": "ben, you",
     "folder": "",
     "when": "",
     "now": "0 frames shared · 0.0 of 200 MB · 1 computer",
     "does": ""
    },
    {
     "id": "invite",
     "title": "Invite somebody",
     "folder": "",
     "when": "",
     "now": "a link for one person, once, for 7 days",
     "does": "copy a link"
    },
    {
     "id": "person-ada",
     "title": "ada",
     "folder": "sure, by invitation",
     "when": "1m",
     "now": "you have 1 of theirs",
     "does": "write to ada"
    },
    {
     "id": "shared-ada.4abf8a196a5ebe28",
     "title": "Monthly revenue",
     "folder": "from ada",
     "when": "1m",
     "now": "The revenue for the board, with tax",
     "does": "look, then go in"
    },
    {
     "id": "lend",
     "title": "Let somebody read a file here",
     "folder": "",
     "when": "",
     "now": "only to read, and it stays on this computer",
     "does": "choose the file"
    },
    {
     "id": "newkey",
     "title": "Add a key to the server",
     "folder": "",
     "when": "",
     "now": "for a source in the cloud, and nobody gets it",
     "does": "type it"
    }
   ]
  },
  "ada": {
   "on": 4,
   "rows": [
    {
     "id": "server",
     "title": "192.168.1.20:4620",
     "folder": "",
     "when": "on",
     "now": "you are ada, with ben",
     "does": ""
    },
    {
     "id": "you",
     "title": "ada, you",
     "folder": "",
     "when": "",
     "now": "1 frame shared · 0.0 of 200 MB · 1 computer",
     "does": ""
    },
    {
     "id": "invite",
     "title": "Invite somebody",
     "folder": "",
     "when": "",
     "now": "a link for one person, once, for 7 days",
     "does": "copy a link"
    },
    {
     "id": "person-ben",
     "title": "ben",
     "folder": "sure, by invitation",
     "when": "1m",
     "now": "has 1 frame of yours",
     "does": "write to ben"
    },
    {
     "id": "shared-4abf8a196a5ebe28",
     "title": "Monthly revenue",
     "folder": "with ben",
     "when": "1m",
     "now": "The revenue for the board, with tax",
     "does": "share it with more"
    }
   ]
  },
  "disk": [
   {
    "id": "user/ada",
    "what": "An account, ada",
    "note": "its keys, locked with a passphrase",
    "locked": "suy56qkPJuf0oIv-2Lsfyg2xWW2yv7S7xrhIdq-2jTWa_XKp2ENz5ZXBH_OcKWNV-G8_Gm4Wjd6Mc3diaz8uA4wB55Vz_Iefw-N9WJ5Q_PxUev0Jq5W5DCt61e3PT3XFurCA8Gr5mNQOnpuZxnvVLbH1I0pLAt651EDMkStVVC9Iy1muV3L79Oc8yu8t_AKW_x_ROc5GZlXxVg_MgV-bMvVsKqIG"
   },
   {
    "id": "user/ben",
    "what": "An account, ben",
    "note": "its keys, locked with a passphrase",
    "locked": "tzZz8RwUYSN9D9OEBp9aPoM606fGn50t8dxX3bsAH4ZHtlD5nWGBdRFCiFVMXJzOa1bI8Vxt9IfrnFi39vyu1FTSzrWd9k7-K9WxTH3_r2CIolFNm0NCYx784iorHGC2u1oFnyT8weL5ABYQiuEpWLhdelhj5WyvM6Rn5T96YUST0L-T_7tzKMUap_wF6fiCO52MIHjmmDv20hNEtQaI-m7PdVM2"
   },
   {
    "id": "frames/ada/4abf8a196a5ebe28",
    "what": "ada shares with ben",
    "note": "21 KB",
    "locked": "A8Fh//B2o15Od+XVS2OYs/eK2zAw2UOf7fUaRXR5gOV7DmvOpvHPFVdTgYtm4zFtynqsskwd4q5XQOZGCgHYP3hUFoGau38cj/oCY8g6sO6nkBl4WociRYC6+JZkj5MkAkW7Uu9iCwqrMv6NFCDuN/aO1PhujgpJbfklXbEM5nTTqrNa52tI4kLre5FpA2YABFANUkk4en+7C+Fm7GJ9iW3YvSY1"
   }
  ]
 },
 {
  "name": "Compare",
  "says": "His number is another one. The computer of Ben says why, and the server hears nothing of it.",
  "ben": {
   "compare": true
  },
  "ada": {
   "on": 4,
   "rows": [
    {
     "id": "server",
     "title": "192.168.1.20:4620",
     "folder": "",
     "when": "on",
     "now": "you are ada, with ben",
     "does": ""
    },
    {
     "id": "you",
     "title": "ada, you",
     "folder": "",
     "when": "",
     "now": "1 frame shared · 0.0 of 200 MB · 1 computer",
     "does": ""
    },
    {
     "id": "invite",
     "title": "Invite somebody",
     "folder": "",
     "when": "",
     "now": "a link for one person, once, for 7 days",
     "does": "copy a link"
    },
    {
     "id": "person-ben",
     "title": "ben",
     "folder": "sure, by invitation",
     "when": "1m",
     "now": "has 1 frame of yours",
     "does": "write to ben"
    },
    {
     "id": "shared-4abf8a196a5ebe28",
     "title": "Monthly revenue",
     "folder": "with ben",
     "when": "1m",
     "now": "The revenue for the board, with tax",
     "does": "share it with more"
    }
   ]
  },
  "disk": [
   {
    "id": "user/ada",
    "what": "An account, ada",
    "note": "its keys, locked with a passphrase",
    "locked": "suy56qkPJuf0oIv-2Lsfyg2xWW2yv7S7xrhIdq-2jTWa_XKp2ENz5ZXBH_OcKWNV-G8_Gm4Wjd6Mc3diaz8uA4wB55Vz_Iefw-N9WJ5Q_PxUev0Jq5W5DCt61e3PT3XFurCA8Gr5mNQOnpuZxnvVLbH1I0pLAt651EDMkStVVC9Iy1muV3L79Oc8yu8t_AKW_x_ROc5GZlXxVg_MgV-bMvVsKqIG"
   },
   {
    "id": "user/ben",
    "what": "An account, ben",
    "note": "its keys, locked with a passphrase",
    "locked": "tzZz8RwUYSN9D9OEBp9aPoM606fGn50t8dxX3bsAH4ZHtlD5nWGBdRFCiFVMXJzOa1bI8Vxt9IfrnFi39vyu1FTSzrWd9k7-K9WxTH3_r2CIolFNm0NCYx784iorHGC2u1oFnyT8weL5ABYQiuEpWLhdelhj5WyvM6Rn5T96YUST0L-T_7tzKMUap_wF6fiCO52MIHjmmDv20hNEtQaI-m7PdVM2"
   },
   {
    "id": "frames/ada/4abf8a196a5ebe28",
    "what": "ada shares with ben",
    "note": "21 KB",
    "locked": "A8Fh//B2o15Od+XVS2OYs/eK2zAw2UOf7fUaRXR5gOV7DmvOpvHPFVdTgYtm4zFtynqsskwd4q5XQOZGCgHYP3hUFoGau38cj/oCY8g6sO6nkBl4WociRYC6+JZkj5MkAkW7Uu9iCwqrMv6NFCDuN/aO1PhujgpJbfklXbEM5nTTqrNa52tI4kLre5FpA2YABFANUkk4en+7C+Fm7GJ9iW3YvSY1"
   }
  ],
  "quiet": true
 },
 {
  "name": "Read a file",
  "says": "Ada reads the export of Ben where it is, as it is now. She cannot change it, and the server keeps no copy.",
  "ben": {
   "on": 5,
   "rows": [
    {
     "id": "server",
     "title": "192.168.1.20:4620",
     "folder": "yours",
     "when": "on",
     "now": "you are ben, with ada",
     "does": ""
    },
    {
     "id": "you",
     "title": "ben, you",
     "folder": "",
     "when": "",
     "now": "0 frames shared · 0.0 of 200 MB · 1 computer",
     "does": ""
    },
    {
     "id": "invite",
     "title": "Invite somebody",
     "folder": "",
     "when": "",
     "now": "a link for one person, once, for 7 days",
     "does": "copy a link"
    },
    {
     "id": "person-ada",
     "title": "ada",
     "folder": "sure, by invitation",
     "when": "1m",
     "now": "you have 1 of theirs",
     "does": "write to ada"
    },
    {
     "id": "shared-ada.4abf8a196a5ebe28",
     "title": "Monthly revenue",
     "folder": "from ada",
     "when": "1m",
     "now": "The revenue for the board, with tax",
     "does": "look, then go in"
    },
    {
     "id": "lent-bVpt-M9aSUTEVb2W",
     "title": "invoices.csv",
     "folder": "ada can read it",
     "when": "",
     "now": "nobody has read it yet · ~/exports",
     "does": ""
    },
    {
     "id": "lend",
     "title": "Let somebody read a file here",
     "folder": "",
     "when": "",
     "now": "only to read, and it stays on this computer",
     "does": "choose the file"
    },
    {
     "id": "newkey",
     "title": "Add a key to the server",
     "folder": "",
     "when": "",
     "now": "for a source in the cloud, and nobody gets it",
     "does": "type it"
    }
   ]
  },
  "ada": {
   "on": 5,
   "rows": [
    {
     "id": "server",
     "title": "192.168.1.20:4620",
     "folder": "",
     "when": "on",
     "now": "you are ada, with ben",
     "does": ""
    },
    {
     "id": "you",
     "title": "ada, you",
     "folder": "",
     "when": "",
     "now": "1 frame shared · 0.0 of 200 MB · 1 computer",
     "does": ""
    },
    {
     "id": "invite",
     "title": "Invite somebody",
     "folder": "",
     "when": "",
     "now": "a link for one person, once, for 7 days",
     "does": "copy a link"
    },
    {
     "id": "person-ben",
     "title": "ben",
     "folder": "sure, by invitation",
     "when": "1m",
     "now": "has 1 frame of yours",
     "does": "write to ben"
    },
    {
     "id": "shared-4abf8a196a5ebe28",
     "title": "Monthly revenue",
     "folder": "with ben",
     "when": "1m",
     "now": "The revenue for the board, with tax",
     "does": "share it with more"
    },
    {
     "id": "given-bVpt-M9aSUTEVb2W",
     "title": "invoices.csv",
     "folder": "data of ben",
     "when": "1m",
     "now": "62 KB · as it is now on the computer of ben",
     "does": "save a copy"
    }
   ]
  },
  "disk": [
   {
    "id": "user/ada",
    "what": "An account, ada",
    "note": "its keys, locked with a passphrase",
    "locked": "suy56qkPJuf0oIv-2Lsfyg2xWW2yv7S7xrhIdq-2jTWa_XKp2ENz5ZXBH_OcKWNV-G8_Gm4Wjd6Mc3diaz8uA4wB55Vz_Iefw-N9WJ5Q_PxUev0Jq5W5DCt61e3PT3XFurCA8Gr5mNQOnpuZxnvVLbH1I0pLAt651EDMkStVVC9Iy1muV3L79Oc8yu8t_AKW_x_ROc5GZlXxVg_MgV-bMvVsKqIG"
   },
   {
    "id": "user/ben",
    "what": "An account, ben",
    "note": "its keys, locked with a passphrase",
    "locked": "tzZz8RwUYSN9D9OEBp9aPoM606fGn50t8dxX3bsAH4ZHtlD5nWGBdRFCiFVMXJzOa1bI8Vxt9IfrnFi39vyu1FTSzrWd9k7-K9WxTH3_r2CIolFNm0NCYx784iorHGC2u1oFnyT8weL5ABYQiuEpWLhdelhj5WyvM6Rn5T96YUST0L-T_7tzKMUap_wF6fiCO52MIHjmmDv20hNEtQaI-m7PdVM2"
   },
   {
    "id": "frames/ada/4abf8a196a5ebe28",
    "what": "ada shares with ben",
    "note": "21 KB",
    "locked": "A8Fh//B2o15Od+XVS2OYs/eK2zAw2UOf7fUaRXR5gOV7DmvOpvHPFVdTgYtm4zFtynqsskwd4q5XQOZGCgHYP3hUFoGau38cj/oCY8g6sO6nkBl4WociRYC6+JZkj5MkAkW7Uu9iCwqrMv6NFCDuN/aO1PhujgpJbfklXbEM5nTTqrNa52tI4kLre5FpA2YABFANUkk4en+7C+Fm7GJ9iW3YvSY1"
   }
  ],
  "through": {
   "what": "invoices.csv goes through, for ada",
   "note": "62 KB, only to read, not kept",
   "locked": "U4sngk954WfeEMawn4mTcROHqY77u2Ne0rDyba11SfoRYrFvsvs3ntRQbgwW8jOeIQh+mcWNscodlDqlcdrVUUNM87IwhwK9DtMxDqc31vRHtsyXkPYnG3ClqvgP5QZIr3hPgPkHSbX3u1+2GjxX4bAs8w4OIUt4IG9HuXtxqXZSz8gWO4FDBvg8guuc/YgI33CbZuxXpERvyH4nMZvrpg8LPnec"
  }
 },
 {
  "name": "Use a key",
  "says": "The server asks a source in the cloud with a key of Ben. Ada gets the answer for what was granted, and never the key.",
  "ben": {
   "on": 7,
   "rows": [
    {
     "id": "server",
     "title": "192.168.1.20:4620",
     "folder": "yours",
     "when": "on",
     "now": "you are ben, with ada",
     "does": ""
    },
    {
     "id": "you",
     "title": "ben, you",
     "folder": "",
     "when": "",
     "now": "0 frames shared · 0.0 of 200 MB · 1 computer",
     "does": ""
    },
    {
     "id": "invite",
     "title": "Invite somebody",
     "folder": "",
     "when": "",
     "now": "a link for one person, once, for 7 days",
     "does": "copy a link"
    },
    {
     "id": "person-ada",
     "title": "ada",
     "folder": "sure, by invitation",
     "when": "1m",
     "now": "you have 1 of theirs",
     "does": "write to ada"
    },
    {
     "id": "shared-ada.4abf8a196a5ebe28",
     "title": "Monthly revenue",
     "folder": "from ada",
     "when": "1m",
     "now": "The revenue for the board, with tax",
     "does": "look, then go in"
    },
    {
     "id": "lent-bVpt-M9aSUTEVb2W",
     "title": "invoices.csv",
     "folder": "ada can read it",
     "when": "1m",
     "now": "ada has read it · ~/exports",
     "does": ""
    },
    {
     "id": "lent-lBkHKie6GUIFb0zY",
     "title": "api.example.com/v1/orders/*",
     "folder": "granted",
     "when": "1m",
     "now": "to ada · ada has read it · with SHOP_TOKEN",
     "does": "grant it to more"
    },
    {
     "id": "key-SHOP_TOKEN",
     "title": "SHOP_TOKEN",
     "folder": "key for api.example.com",
     "when": "",
     "now": "granted to ada",
     "does": "grant an address"
    },
    {
     "id": "key-BILLING_KEY",
     "title": "BILLING_KEY",
     "folder": "key for billing.example.com",
     "when": "",
     "now": "granted to nobody",
     "does": "grant an address"
    },
    {
     "id": "lend",
     "title": "Let somebody read a file here",
     "folder": "",
     "when": "",
     "now": "only to read, and it stays on this computer",
     "does": "choose the file"
    },
    {
     "id": "newkey",
     "title": "Add a key to the server",
     "folder": "",
     "when": "",
     "now": "for a source in the cloud, and nobody gets it",
     "does": "type it"
    }
   ]
  },
  "ada": {
   "on": 6,
   "rows": [
    {
     "id": "server",
     "title": "192.168.1.20:4620",
     "folder": "",
     "when": "on",
     "now": "you are ada, with ben",
     "does": ""
    },
    {
     "id": "you",
     "title": "ada, you",
     "folder": "",
     "when": "",
     "now": "1 frame shared · 0.0 of 200 MB · 1 computer",
     "does": ""
    },
    {
     "id": "invite",
     "title": "Invite somebody",
     "folder": "",
     "when": "",
     "now": "a link for one person, once, for 7 days",
     "does": "copy a link"
    },
    {
     "id": "person-ben",
     "title": "ben",
     "folder": "sure, by invitation",
     "when": "1m",
     "now": "has 1 frame of yours",
     "does": "write to ben"
    },
    {
     "id": "shared-4abf8a196a5ebe28",
     "title": "Monthly revenue",
     "folder": "with ben",
     "when": "1m",
     "now": "The revenue for the board, with tax",
     "does": "share it with more"
    },
    {
     "id": "given-bVpt-M9aSUTEVb2W",
     "title": "invoices.csv",
     "folder": "data of ben",
     "when": "1m",
     "now": "62 KB · as it is now on the computer of ben",
     "does": "save a copy"
    },
    {
     "id": "given-lBkHKie6GUIFb0zY",
     "title": "api.example.com/v1/orders/*",
     "folder": "granted",
     "when": "",
     "now": "by ben, with SHOP_TOKEN, which stays there",
     "does": "open it for your programs"
    },
    {
     "id": "closed-BILLING_KEY",
     "title": "billing.example.com",
     "folder": "not granted",
     "when": "",
     "now": "the server of ben has a key for it, BILLING_KEY",
     "does": "ask ben for it"
    }
   ]
  },
  "disk": [
   {
    "id": "user/ada",
    "what": "An account, ada",
    "note": "its keys, locked with a passphrase",
    "locked": "suy56qkPJuf0oIv-2Lsfyg2xWW2yv7S7xrhIdq-2jTWa_XKp2ENz5ZXBH_OcKWNV-G8_Gm4Wjd6Mc3diaz8uA4wB55Vz_Iefw-N9WJ5Q_PxUev0Jq5W5DCt61e3PT3XFurCA8Gr5mNQOnpuZxnvVLbH1I0pLAt651EDMkStVVC9Iy1muV3L79Oc8yu8t_AKW_x_ROc5GZlXxVg_MgV-bMvVsKqIG"
   },
   {
    "id": "user/ben",
    "what": "An account, ben",
    "note": "its keys, locked with a passphrase",
    "locked": "tzZz8RwUYSN9D9OEBp9aPoM606fGn50t8dxX3bsAH4ZHtlD5nWGBdRFCiFVMXJzOa1bI8Vxt9IfrnFi39vyu1FTSzrWd9k7-K9WxTH3_r2CIolFNm0NCYx784iorHGC2u1oFnyT8weL5ABYQiuEpWLhdelhj5WyvM6Rn5T96YUST0L-T_7tzKMUap_wF6fiCO52MIHjmmDv20hNEtQaI-m7PdVM2"
   },
   {
    "id": "frames/ada/4abf8a196a5ebe28",
    "what": "ada shares with ben",
    "note": "21 KB",
    "locked": "A8Fh//B2o15Od+XVS2OYs/eK2zAw2UOf7fUaRXR5gOV7DmvOpvHPFVdTgYtm4zFtynqsskwd4q5XQOZGCgHYP3hUFoGau38cj/oCY8g6sO6nkBl4WociRYC6+JZkj5MkAkW7Uu9iCwqrMv6NFCDuN/aO1PhujgpJbfklXbEM5nTTqrNa52tI4kLre5FpA2YABFANUkk4en+7C+Fm7GJ9iW3YvSY1"
   }
  ],
  "through": {
   "what": "api.example.com answers, for ada",
   "note": "asked with SHOP_TOKEN, which stays here",
   "locked": ""
  }
 },
 {
  "name": "Take back",
  "says": "Each of them takes back what is theirs. What was opened stays opened, and nothing more comes.",
  "ben": {
   "on": 4,
   "rows": [
    {
     "id": "server",
     "title": "192.168.1.20:4620",
     "folder": "yours",
     "when": "on",
     "now": "you are ben, with ada",
     "does": ""
    },
    {
     "id": "you",
     "title": "ben, you",
     "folder": "",
     "when": "",
     "now": "0 frames shared · 0.0 of 200 MB · 1 computer",
     "does": ""
    },
    {
     "id": "invite",
     "title": "Invite somebody",
     "folder": "",
     "when": "",
     "now": "a link for one person, once, for 7 days",
     "does": "copy a link"
    },
    {
     "id": "person-ada",
     "title": "ada",
     "folder": "sure, by invitation",
     "when": "1m",
     "now": "you have 1 of theirs",
     "does": "write to ada"
    },
    {
     "id": "shared-ada.4abf8a196a5ebe28",
     "title": "Monthly revenue",
     "folder": "from ada",
     "when": "1m",
     "now": "taken back since · The revenue for the board, with tax",
     "does": "look, then go in"
    },
    {
     "id": "lent-bVpt-M9aSUTEVb2W",
     "title": "invoices.csv",
     "folder": "ada can read it",
     "when": "1m",
     "now": "ada has read it · ~/exports",
     "does": ""
    },
    {
     "id": "key-SHOP_TOKEN",
     "title": "SHOP_TOKEN",
     "folder": "key for api.example.com",
     "when": "",
     "now": "granted to nobody",
     "does": "grant an address"
    },
    {
     "id": "key-BILLING_KEY",
     "title": "BILLING_KEY",
     "folder": "key for billing.example.com",
     "when": "",
     "now": "granted to nobody",
     "does": "grant an address"
    },
    {
     "id": "lend",
     "title": "Let somebody read a file here",
     "folder": "",
     "when": "",
     "now": "only to read, and it stays on this computer",
     "does": "choose the file"
    },
    {
     "id": "newkey",
     "title": "Add a key to the server",
     "folder": "",
     "when": "",
     "now": "for a source in the cloud, and nobody gets it",
     "does": "type it"
    }
   ]
  },
  "ada": {
   "on": 5,
   "rows": [
    {
     "id": "server",
     "title": "192.168.1.20:4620",
     "folder": "",
     "when": "on",
     "now": "you are ada, with ben",
     "does": ""
    },
    {
     "id": "you",
     "title": "ada, you",
     "folder": "",
     "when": "",
     "now": "0 frames shared · 0.0 of 200 MB · 1 computer",
     "does": ""
    },
    {
     "id": "invite",
     "title": "Invite somebody",
     "folder": "",
     "when": "",
     "now": "a link for one person, once, for 7 days",
     "does": "copy a link"
    },
    {
     "id": "person-ben",
     "title": "ben",
     "folder": "sure, by invitation",
     "when": "1m",
     "now": "nothing shared yet",
     "does": "write to ben"
    },
    {
     "id": "given-bVpt-M9aSUTEVb2W",
     "title": "invoices.csv",
     "folder": "data of ben",
     "when": "1m",
     "now": "62 KB · as it is now on the computer of ben",
     "does": "save a copy"
    },
    {
     "id": "closed-SHOP_TOKEN",
     "title": "api.example.com",
     "folder": "not granted",
     "when": "",
     "now": "the server of ben has a key for it, SHOP_TOKEN",
     "does": "ask ben for it"
    },
    {
     "id": "closed-BILLING_KEY",
     "title": "billing.example.com",
     "folder": "not granted",
     "when": "",
     "now": "the server of ben has a key for it, BILLING_KEY",
     "does": "ask ben for it"
    }
   ]
  },
  "disk": [
   {
    "id": "user/ada",
    "what": "An account, ada",
    "note": "its keys, locked with a passphrase",
    "locked": "suy56qkPJuf0oIv-2Lsfyg2xWW2yv7S7xrhIdq-2jTWa_XKp2ENz5ZXBH_OcKWNV-G8_Gm4Wjd6Mc3diaz8uA4wB55Vz_Iefw-N9WJ5Q_PxUev0Jq5W5DCt61e3PT3XFurCA8Gr5mNQOnpuZxnvVLbH1I0pLAt651EDMkStVVC9Iy1muV3L79Oc8yu8t_AKW_x_ROc5GZlXxVg_MgV-bMvVsKqIG"
   },
   {
    "id": "user/ben",
    "what": "An account, ben",
    "note": "its keys, locked with a passphrase",
    "locked": "tzZz8RwUYSN9D9OEBp9aPoM606fGn50t8dxX3bsAH4ZHtlD5nWGBdRFCiFVMXJzOa1bI8Vxt9IfrnFi39vyu1FTSzrWd9k7-K9WxTH3_r2CIolFNm0NCYx784iorHGC2u1oFnyT8weL5ABYQiuEpWLhdelhj5WyvM6Rn5T96YUST0L-T_7tzKMUap_wF6fiCO52MIHjmmDv20hNEtQaI-m7PdVM2"
   }
  ]
 }
];
const SERVER = [
 {
  "id": "server",
  "title": "192.168.1.20:4620",
  "folder": "yours",
  "when": "on",
  "now": "you are ben, with ada",
  "does": "",
  "blocked": "you are ben, with ada",
  "words": null,
  "page": [
   {
    "title": "What sharing needs",
    "items": [
     {
      "what": "A server:",
      "name": "http://192.168.1.20:4620",
      "note": "on this computer",
      "state": "here"
     },
     {
      "what": "Your account:",
      "name": "ben",
      "state": "here"
     },
     {
      "what": "Somebody to share with:",
      "name": "ada",
      "state": "here"
     }
    ]
   },
   {
    "title": "Next",
    "lines": [
     "Invite somebody, in the row below."
    ]
   },
   {
    "title": "Good to know",
    "lines": [
     "Only this computer reaches that server. For somebody on another one it has to run with 0.0.0.0, as in fiindz frame serve 4620 0.0.0.0 --data ~/frames."
    ],
    "list": true
   },
   {
    "title": "Its keys, for sources in the cloud",
    "items": [
     {
      "what": "SHOP_TOKEN",
      "name": "api.example.com",
      "note": "ada",
      "state": "here"
     },
     {
      "what": "BILLING_KEY",
      "name": "billing.example.com",
      "note": "granted to nobody",
      "state": "here"
     }
    ]
   },
   {
    "title": "Where it keeps its things",
    "lines": [
     "~/server data"
    ]
   },
   {
    "title": "Who can do what",
    "list": true,
    "lines": [
     "Nobody runs it for the others: everybody changes only what is theirs.",
     "Nothing can be read there. It is locked on this computer, for the people you name."
    ]
   }
  ],
  "note": "",
  "about": "",
  "did": []
 },
 {
  "id": "you",
  "title": "ben, you",
  "folder": "",
  "when": "",
  "now": "0 frames shared · 0.0 of 200 MB · 1 computer",
  "does": "",
  "blocked": "⌘C copies your words",
  "words": null,
  "page": [
   {
    "title": "ben, on 192.168.1.20:4620",
    "lines": [
     "Your words, for those who want to be sure that it is you:",
     "harbor coach volcano actor ocean drum forest lily"
    ],
    "kind": "code"
   },
   {
    "title": "Your room there",
    "lines": [
     "0.0 of 200 MB, 0 frames"
    ]
   },
   {
    "title": "Where you are logged in",
    "items": [
     {
      "what": "this computer",
      "name": "",
      "note": "",
      "state": "here"
     }
    ]
   },
   {
    "title": "In a terminal",
    "lines": [
     "fiindz frame logout  this computer",
     "fiindz frame passphrase  another passphrase",
     "fiindz frame leave  delete all of it"
    ],
    "kind": "code"
   }
  ],
  "note": "",
  "about": "",
  "did": []
 },
 {
  "id": "invite",
  "title": "Invite somebody",
  "folder": "",
  "when": "",
  "now": "a link for one person, once, for 7 days",
  "does": "copy a link",
  "words": null,
  "page": [
   {
    "title": "What the link does",
    "list": true,
    "lines": [
     "One person makes an account with it, once, within 7 days.",
     "It proves to them which key is yours, and to you which is theirs, so nobody has to compare words.",
     "Whoever has it can use it. So it goes to one person, on a way only they read."
    ]
   },
   {
    "title": "What they do with it",
    "lines": [
     "They paste it into the search of this list, or type fiindz frame join with it, in quotes."
    ]
   }
  ],
  "note": "",
  "about": "",
  "did": []
 },
 {
  "id": "person-ada",
  "title": "ada",
  "folder": "sure, by invitation",
  "when": "1m",
  "now": "you have 1 of theirs",
  "does": "write to ada",
  "words": [
   "send",
   "ada"
  ],
  "page": [
   {
    "title": "Is it really ada?",
    "items": [
     {
      "what": "Yes: ada came with an invitation, and the link proves the key.",
      "name": "",
      "state": "same"
     }
    ]
   },
   {
    "title": "The words of ada",
    "lines": [
     "aunt horse goblet uncle mountain lily koala pocket"
    ],
    "kind": "code"
   },
   {
    "title": "What you have of ada",
    "items": [
     {
      "what": "Monthly revenue",
      "name": "",
      "note": "version 1, 1m"
     }
    ]
   },
   {
    "title": "What ada can read with the keys of your server",
    "items": [
     {
      "what": "Granted:",
      "name": "api.example.com/v1/orders/*",
      "note": "with SHOP_TOKEN · read 1m ago",
      "state": "here"
     },
     {
      "what": "Not granted:",
      "name": "billing.example.com",
      "note": "BILLING_KEY",
      "state": "missing"
     }
    ]
   },
   {
    "title": "To share something",
    "lines": [
     "⌘L on a frame of yours, in the list Frames. It asks with whom, and shows what goes along."
    ]
   }
  ],
  "note": "",
  "about": "",
  "did": []
 },
 {
  "id": "shared-ada.4abf8a196a5ebe28",
  "title": "Monthly revenue",
  "folder": "from ada",
  "when": "1m",
  "now": "The revenue for the board, with tax",
  "does": "look, then go in",
  "words": [
   "use",
   "ada.4abf8a196a5ebe28"
  ],
  "page": [
   {
    "title": "What it is for",
    "lines": [
     "The revenue for the board, with tax"
    ]
   },
   {
    "title": "From",
    "lines": [
     "ada, version 1"
    ]
   }
  ],
  "note": "",
  "about": "",
  "did": []
 },
 {
  "id": "lent-bVpt-M9aSUTEVb2W",
  "title": "invoices.csv",
  "folder": "ada can read it",
  "when": "1m",
  "now": "ada has read it · ~/exports",
  "does": "",
  "blocked": "it is read where it is, and only read",
  "words": null,
  "page": [
   {
    "title": "The file",
    "lines": [
     "~/exports/invoices.csv",
     "62 KB · changed 1m ago"
    ]
   },
   {
    "title": "Who can read it",
    "items": [
     {
      "what": "ada",
      "name": "",
      "note": "read it 1m ago",
      "state": "here"
     }
    ]
   },
   {
    "title": "What that means",
    "list": true,
    "lines": [
     "They get it as it is at that moment, also when it has changed.",
     "They cannot change it, and see nothing beside it.",
     "It goes through your server on this computer, locked for each of them. When that is off, nobody reads it."
    ]
   },
   {
    "title": "In a terminal",
    "lines": [
     "fiindz frame data share ~/exports/invoices.csv WHO",
     "fiindz frame data unshare ~/exports/invoices.csv"
    ],
    "kind": "code"
   }
  ],
  "note": "",
  "about": "",
  "did": []
 },
 {
  "id": "lent-lBkHKie6GUIFb0zY",
  "title": "api.example.com/v1/orders/*",
  "folder": "granted",
  "when": "1m",
  "now": "to ada · ada has read it · with SHOP_TOKEN",
  "does": "grant it to more",
  "words": [
   "env",
   "grant",
   "https://api.example.com/v1/orders/*"
  ],
  "page": [
   {
    "title": "The address",
    "lines": [
     "https://api.example.com/v1/orders/*"
    ],
    "kind": "code"
   },
   {
    "title": "To whom it is granted",
    "items": [
     {
      "what": "ada",
      "name": "",
      "note": "read it 1m ago",
      "state": "here"
     }
    ]
   },
   {
    "title": "What that means",
    "list": true,
    "lines": [
     "Your server asks with SHOP_TOKEN. They get the answer and never the key, and an answer with the key in it does not go on.",
     "They can read all that is below that address, and nothing else there.",
     "There is only reading (GET), and only while your server runs."
    ]
   },
   {
    "title": "In a terminal",
    "lines": [
     "fiindz frame env grant \"https://api.example.com/v1/orders/*\" WHO",
     "fiindz frame env revoke \"https://api.example.com/v1/orders/*\" WHO"
    ],
    "kind": "code"
   }
  ],
  "note": "",
  "about": "",
  "did": []
 },
 {
  "id": "key-SHOP_TOKEN",
  "title": "SHOP_TOKEN",
  "folder": "key for api.example.com",
  "when": "",
  "now": "granted to ada",
  "does": "grant an address",
  "words": [
   "env",
   "grant",
   "SHOP_TOKEN"
  ],
  "page": [
   {
    "title": "Who can read with it",
    "items": [
     {
      "what": "ada:",
      "name": "api.example.com/v1/orders/*",
      "note": "read 1m ago",
      "state": "here"
     }
    ]
   },
   {
    "title": "Where it is",
    "lines": [
     "~/.config/fiindz/frames/.env, on this computer",
     "It goes to api.example.com and to nobody else, as Authorization: Bearer $SHOP_TOKEN"
    ]
   },
   {
    "title": "What others see of it",
    "list": true,
    "lines": [
     "The people you have added see its name, its host, and whether it is granted to them.",
     "What it stands for is shown nowhere, also not here."
    ]
   },
   {
    "title": "In a terminal",
    "lines": [
     "fiindz frame env",
     "fiindz frame env grant \"https://api.example.com/…\" WHO"
    ],
    "kind": "code"
   }
  ],
  "note": "",
  "about": "",
  "did": []
 },
 {
  "id": "key-BILLING_KEY",
  "title": "BILLING_KEY",
  "folder": "key for billing.example.com",
  "when": "",
  "now": "granted to nobody",
  "does": "grant an address",
  "words": [
   "env",
   "grant",
   "BILLING_KEY"
  ],
  "page": [
   {
    "title": "Who can read with it",
    "items": [
     {
      "what": "ada:",
      "name": "not granted",
      "note": "",
      "state": "missing"
     }
    ]
   },
   {
    "title": "Where it is",
    "lines": [
     "~/.config/fiindz/frames/.env, on this computer",
     "It goes to billing.example.com and to nobody else, as Authorization: Bearer $BILLING_KEY"
    ]
   },
   {
    "title": "What others see of it",
    "list": true,
    "lines": [
     "The people you have added see its name, its host, and whether it is granted to them.",
     "What it stands for is shown nowhere, also not here."
    ]
   },
   {
    "title": "In a terminal",
    "lines": [
     "fiindz frame env",
     "fiindz frame env grant \"https://billing.example.com/…\" WHO"
    ],
    "kind": "code"
   }
  ],
  "note": "",
  "about": "",
  "did": []
 },
 {
  "id": "lend",
  "title": "Let somebody read a file here",
  "folder": "",
  "when": "",
  "now": "only to read, and it stays on this computer",
  "does": "choose the file",
  "words": [
   "data",
   "share"
  ],
  "page": [
   {
    "title": "Next, with ↩",
    "lines": [
     "A new tab shows the data of the project in front, and asks which file and who may read it."
    ]
   },
   {
    "title": "What they get",
    "list": true,
    "lines": [
     "That one file, as it is each time they ask, and only to read.",
     "Nothing else in that folder, and no way to look for it.",
     "What looks like a key or a password, and what is hidden, cannot be chosen."
    ]
   },
   {
    "title": "To send a copy instead",
    "lines": [
     "A frame takes files up to 8 MB along: they stay as they were then, and are there when this computer is off."
    ]
   }
  ],
  "note": "",
  "about": "",
  "did": []
 },
 {
  "id": "newkey",
  "title": "Add a key to the server",
  "folder": "",
  "when": "",
  "now": "for a source in the cloud, and nobody gets it",
  "does": "type it",
  "words": [
   "env",
   "add"
  ],
  "page": [
   {
    "title": "Next, with ↩",
    "lines": [
     "A new tab asks for its name, for the one host it goes to, and for the key, which is not shown while you type."
    ]
   },
   {
    "title": "What it is for",
    "list": true,
    "lines": [
     "A source in the cloud that opens only with a key: others can read it through your server, and never get the key.",
     "Nobody can read anything because it is there. You grant each address to each person."
    ]
   },
   {
    "title": "Where it stays",
    "lines": [
     "~/.config/fiindz/frames/.env, on this computer. It is in no frame and in no letter."
    ]
   }
  ],
  "note": "",
  "about": "",
  "did": []
 }
];
const SERVER_NOTE = "1 person, 1 frame, 1 file and 1 address shared";
