# R5 inventor: voice + AI (Track 4)

Written 2026-11-22. Inputs: `HACKATHON.md`, `r4-jury.md`, `r4-innovation-premortem.md`, `catalogue.txt` (441 apps, grepped), `evenhub-docs.md` (grepped), and 13 web searches.

Labels: **Found** = a search result this session, read as a summary and not tested. **Memory** = not checked this session. "Not found" means my searches did not surface it, not that it does not exist. Scores are my judgment.

## Verdict

- **Stake the slot on idea 1, As Said**: a rehearsal lens that rewrites your script to the way you actually say it. Novelty 7, self-score 75.
- **Idea 2, Gaps, fails filter 7 by my own count** (novelty 6.5). Even's first-party Conversate with Prep Notes sits too close, the same way Slack "Today" sat next to Between. I describe it in full because it has the higher usefulness score and the council may weigh that differently.
- Seven other ideas were killed before the write-up (list at the end).
- As Said needs no testnet, no community and no second person, so it keeps the hedge role Between had.

## What the store and the platform say

**Crowded, do not enter** (from `catalogue.txt`):

| Area | Count | Examples |
|---|---|---|
| General AI chat and voice agents | 10+ | AI Chat, Agent Home, OcuClaw, Hermes Voice, Voice Bridge, AISVI, IRIS |
| Claude Code and coding-agent remotes | 9 | Claude Code HUD, Claude Remote, Hrdle, Orca Glass, t3code |
| Translation and captions | 15+ | EVA, Hear, Two-Way Translate, Open Caption |
| Notes, to-do and voice memos | 12+ | Notes, TodoLens (Todoist by voice), Jotodo, Sensemaker |
| Meeting capture and cues | 5 | Meeting Notes, Meeting Map, AI Second Brain, Thought Partner, Genesis Legal Assist |
| Teleprompters and speaker notes | 9 | Cue Prompter, QMe (follows voice), Create Teleprompt (topic to script), Presenter Notes |
| Notion | 4 | Notion, Notion Talk, Notion Vision, Ultimate Brain |
| Gmail and calendar | 8 | Soveli Mail (reply), Gmail Inbox, five calendar viewers |

**Platform facts that shaped the ideas** (from `evenhub-docs.md`):

- `speakerRole` (`self`, `other`, `unknown`) arrived in SDK 0.0.14 on 2026-08-20. It "comes from an app-side algorithm and carries no firmware identity guarantee", and phone-mic capture falls back to `unknown`.
- The docs call the simulator "not a hardware emulator". Whether it reports `speakerRole` is not stated. I assumed it does not, so neither idea depends on it.
- Long press gives a press and a release event, which fits hold-to-talk. The OS claims tap-then-long-press for its menu, so hold cannot be the only path to a feature.
- Audio capture stops if the WebView is suspended. Both ideas are sessions the user opens on purpose and keeps in front.
- Text has five brightness levels per container. Both sketches use dim text for secondary lines.

---

## Idea 1: As Said

### Pitch

**The teleprompter that rewrites itself to the way you actually say it.** You rehearse a talk out loud. Where your mouth keeps choosing different words from the page, one tap makes the page match.

### User and frequency

- Anyone who rehearses a script: founders before a pitch, students before a viva, speakers, people recording a demo video.
- Use is in bursts: 5 to 15 runs in the two days before a talk, then nothing for weeks.
- The first user is the builder: the 3-minute hackathon video and the Dec 3 Demo Day pitch.

### The moment

Standing, walking around the room, no laptop in reach, saying the talk for the fourth time. The written sentence is stiff and you have said it a better way three runs in a row. Today that better version is lost unless you stop, sit down and type.

### Screens

Run screen (script follows the voice; a mark counts changes, nothing interrupts):

```
RUN 3   1:42 / 3:00           line 9 of 21
------------------------------------------
One hold places a stop on every position
you left unprotected.
> Nothing else can be signed from here.

                                   ~ 2 chg
```

Review screen (after the run, one card at a time):

```
CHANGE 1 of 3 · line 6 · said in 3 of 3
WRITTEN
 Our server is architected so that it can
 only sign reduce-only orders.
SAID
 The server can only ever sign less risk.
> KEEP SAID     keep written     cut line
```

### Read → write loop

1. **Read:** the script comes from one Notion page, one paragraph block per line. The lens shows the current and next line and advances as you speak.
2. **Detect:** streaming STT is aligned to the script per sentence. Claude decides whether a mismatch is a real rephrase, a stumble or STT noise, and cleans the spoken version into one written sentence.
3. **Write, one tap:** `KEEP SAID` updates that Notion block. `cut line` archives it. Swipe moves between the three choices.
4. **Write, hold:** hold and speak to insert a new line after the current one. The same action is in the contextual menu, so hold is not the only path.
5. **Time budget:** each run is logged against the target. When a run is over, the review adds `CUT?` cards for lines skipped in most runs.
6. **Undo:** the backend keeps every previous text. A `Changelog` toggle at the foot of the page lists each change, and the last write can be undone from the lens.

No action means no write. A run that ends without review changes nothing.

### Apps and APIs

| Piece | API | Status |
|---|---|---|
| Script store (Track 4) | Notion API, version `2025-09-03`, internal integration token held on the backend | **Found:** page parents and `PATCH /v1/blocks/{id}/children` work under this version with a bearer token (official upgrade guide plus third-party skill files). **Memory:** `PATCH /v1/blocks/{block_id}` to update a paragraph and `archived: true` to remove it. Check both in the first hour. |
| Judgment and clean-up (Track 4) | Claude, small model, structured output | Memory. Confirm the model ID from the Claude API reference at kickoff. |
| STT | Deepgram or Whisper streaming from the backend | Memory. The `asr` template already delivers 100 ms PCM frames. |
| Stretch: Google Docs as the script store | Docs API `documents.batchUpdate` | **Found:** Google's page says the API can read suggestions but cannot create, accept or reject them. A Docs version would have to edit the text directly. Notion is the first build because it needs no OAuth. |

### Novelty: 7/10

| What exists | Status | Gap |
|---|---|---|
| Voice-following teleprompters: Even's own Teleprompt (AI pace detection), QMe in the store, PromptSmart-style phone apps, Autoscript for broadcast | Found | They advance the text. None edits it. |
| Meta Ray-Ban Display teleprompter (January 2026): paste text, page with the Neural Band | Found | No voice following or editing mentioned. |
| MentraOS store: Teleprompter, Notes, Captions, Translation | Found | Same. |
| Rehearsal coaches: GoScript "Rehearsal Review" with a confidence score; Yoodli and PowerPoint Speaker Coach | Found (GoScript), Memory (the other two) | They score delivery. They do not change the script. |
| Patents: word-for-word comparison of speech to script; fuzzy match that stops highlighting when the speaker strays; a call-centre patent that mines script deviations offline to propose script changes | Found | The technique is known. The call-centre patent is the closest idea, and it is offline and for agents. |
| A shipping product that writes rehearsal ad-libs back into the script | **Not found** in two searches | This is the claim. |

Honest limit: the judges' first impression will be "the tenth teleprompter". The novelty is in the write-back, so the video must open on the review card and not on scrolling text.

### Biggest risk

**Alignment noise looks like bad AI.** If STT errors or stumbles produce false change cards, the review step becomes a chore and the demo looks broken.

- Only propose a change after the same rephrase appears in two or more runs.
- Cap the review at five cards per run.
- Day 1 spike: ten real runs of a 20-line script; false cards must be under one per run or the idea is dropped.
- Second risk: episodic use limits the usefulness score.

### Filters

| # | Filter | Result |
|---|---|---|
| 1 | Not a trader or moderator | Pass |
| 2 | Foreground session | Pass: a rehearsal is a session by nature |
| 3 | No banned dependencies | Pass |
| 4 | Fast, real write | Pass: one tap edits a real Notion page |
| 5 | Simulator | Pass: mic, tap, swipe, long press; no IMU, no `speakerRole` |
| 6 | 5.5 days solo | Pass, if the Day 1 alignment spike passes |
| 7 | Novelty ≥7 | Pass at 7 |

### Self-score: 75

| Criterion | Score | Why |
|---|---|---|
| Usefulness on G2 (25) | 18 | Standing rehearsal is a true heads-up moment. Use is in bursts. |
| Read & write (20) | 16 | One tap writes; AI drafts the cleaned line; hold inserts. |
| Technical (20) | 15 | Real Notion page, real STT. Alignment quality is unproven. |
| UX (15) | 12 | Two screens, nothing interrupts the run. |
| Business & safety (20) | 14 | Only the wearer's voice, one page in scope, full undo. Market is modest. |

---

## Idea 2: Gaps (fails filter 7 on my count)

### Pitch

**A lens that shows only what has not been said yet.** You load a rubric before a pitch or interview. As the other person covers each item, it leaves the lens. What remains is what to ask. At the end, one tap writes the scorecard.

### User and frequency

- Investors hearing pitches, hiring managers running interviews, hackathon and grant judges.
- Three to fifteen sessions a week for an active investor or interviewer.
- Two of the five role-played jurors in R4 are this user, and Demo Day is on Dec 3.

### The moment

Minute 12 of a 20-minute pitch. You are holding eye contact and cannot type. You need to know which of your seven standard questions are still open before time runs out.

### Screen

```
PITCH · Acme Robotics         12:40   live
STILL OPEN                          3 of 7
> Unit economics
  Why now
  Moat
HEARD  Traction: "40 paying teams"
tap = asked · menu = score and file
```

### Read → write loop

1. **Read:** the rubric is a Notion database template. Streaming STT feeds Claude, which files each claim under a criterion with a short quote. Covered items leave the list.
2. **Write during:** tap marks the selected gap as asked.
3. **Write after:** the score screen shows one criterion at a time with its evidence quote. Tap cycles 1 to 5. A criterion with no evidence is written as `no evidence`.
4. **Write, hold:** a 10-second spoken verdict that Claude turns into the summary field.
5. **File:** one tap creates the row in the Deals or Candidates database.

### Apps and APIs

Notion API `2025-09-03` (page creation uses a data source parent: **Found**, official upgrade guide), Claude, streaming STT. Same stack as idea 1.

### Novelty: 6.5/10

| What exists | Status | Effect |
|---|---|---|
| **Even Conversate with Prep Notes** (first-party on G2): load a note before a meeting or interview; AI cues appear on the lens during it; transcript and summary saved in the Even app | Found | The closest neighbour, and it is the host's own feature. It shows what to say. It does not track what is missing or write a scorecard elsewhere. |
| Balto and Cresta: live checklists that tick off items as an agent says them | Found | "Checklist that listens" is established in call centres. |
| BrightHire (now part of Zoom) and Metaview: scorecard questions shown during video interviews, live prompts, one-click scorecard to the ATS | Found | The interviewer scorecard loop exists on video calls. |
| Granola, Fireflies and Wispr for VCs: pitch templates and notes | Found | No live "not yet covered" list found. |
| In-person coverage gaps on any smart glasses | Not found | The remaining claim: in person, inverted (gaps only), with a scorecard write. |

The pattern is a recombination and the nearest product is first-party. That is the Between failure again.

### Biggest risk

**It transcribes the other person.** Even has already had press about saved conversations (Tom's Guide, found). G2 has no recording light. Mitigations: a consent line on the start card, no audio stored, only the quotes filed under criteria are kept. These reduce the problem and do not remove it. The demo also needs a second speaker.

### Self-score: 74

| Criterion | Score | Why |
|---|---|---|
| Usefulness on G2 (25) | 20 | Eye contact plus time pressure; weekly use. |
| Read & write (20) | 15 | The valuable part is passive; writes are tap-to-score and one row. |
| Technical (20) | 15 | Real STT and Notion; extraction quality needs tuning. |
| UX (15) | 12 | A list that shrinks to empty reads at a glance. |
| Business & safety (20) | 12 | Clear buyers, but third-party speech and first-party overlap. |

---

## Killed before the write-up

| Idea | Why |
|---|---|
| **My Word**: log only the promises the wearer makes, dropping every frame where `speakerRole` is not `self` | Fails filter 5. The guarantee rests on a field the docs say has no identity guarantee and that the simulator probably does not report. Without it the app is TodoLens. Taya's pendant and MIT's MeMic already do wearer-only capture (found). |
| AMA host: spoken answers become written replies to each asker on Telegram | Same community and same prize as Mod Duty, and the demo needs an audience. |
| Voice stocktake to Google Sheets | Voice picking and hands-free inspection are decades old on enterprise headsets (memory). Weak AI role. |
| Clinic scribe with missing-field prompts | Medical safety, and no track app as the write target beyond a doc. |
| "Running late" one-phrase email to attendees | Google Calendar already has it as a quick response (memory). Novelty about 4. |
| Voice to Telegram channel post | Article Publisher does this for WordPress; five Telegram reply apps exist. |
| Spot rebalance on Binance testnet by voice | Same shape as Guard; monthly use. |

## Recommendation

**Stake the slot on As Said**, conditional on the Day 1 alignment spike (under one false change card per run across ten runs).

- It is the only candidate where I found no shipping product doing the core action.
- It records nobody but the wearer.
- One person can demo it with real data, and the demo video's own script can be the proof: show the Notion changelog of the script being rehearsed.
- If the council values usefulness over the novelty threshold, Gaps is the alternative, and it should be pitched as a companion to Conversate, not a rival.

## Sources

- [Even Realities: Conversate](https://evenrealities.com/conversate)
- [Even support: Conversate and Prep Notes](https://support.evenrealities.com/hc/en-us/articles/14273795154319)
- [Digital Trends: G2 meeting prep and apps](https://www.digitaltrends.com/wearables/even-realities-g2-smart-glasses-can-now-prep-you-for-meetings-and-run-apps-right-in-front-of-your-eyes/)
- [Tom's Guide: Even Realities CEO on saved conversations](https://tomsguide.com/computing/smart-glasses/exclusive-i-grilled-even-realities-ceo-on-the-dystopian-ethics-of-ai-smart-glasses-after-they-covertly-saved-my-late-night-chat-with-my-wife)
- [Even Realities: teleprompter glasses](https://www.evenrealities.com/teleprompter-glasses)
- [Meta: Ray-Ban Display teleprompter, CES 2026](https://www.meta.com/blog/ces-2026-meta-ray-ban-display-teleprompter-emg-handwriting-garmin-unified-cabin-university-of-utah-tetraski/)
- [Meta developers: build for display glasses](https://developers.meta.com/blog/build-for-display-glasses/)
- [Mentra app listing](https://apps.apple.com/app/mentra-the-smart-glasses-app/id6747363193)
- [GoScript: AI Teleprompter](https://apps.apple.com/app/id6761773327)
- [Autoscript voice-controlled prompting](https://tvtechnology.com/equipment/autoscript-introduces-voice-controlled-teleprompting-solution)
- [Patent: speaking technique improvement assistant](https://patents.justia.com/patent/11341331)
- [Balto: smart checklists](https://balto.ai/real-time-guidance)
- [BrightHire at Zoom](https://www.zoom.com/en/products/brighthire/)
- [Metaview review](https://peoplemanagingpeople.com/tools/metaview-review/)
- [Fireflies for venture capital](https://fireflies.ai/use-cases/venture-capital)
- [Wareable: Taya necklace](https://www.wareable.com/fashion/taya-necklace-ai-wearable-pre-orders-live)
- [MIT Media Lab: MeMic](https://www.media.mit.edu/projects/memic/overview/)
- [Notion API upgrade guide 2025-09-03](https://developers.notion.com/docs/upgrade-guide-2025-09-03)
- [Google Docs API: suggestions](https://developers.google.com/docs/api/how-tos/suggestions)
