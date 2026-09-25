# Illustration assets

Drop the real PNG/SVG art here using these exact filenames. `Illustration.jsx`
(`src/components/Illustration.jsx`) loads `./<name>.png` from this folder via
`import.meta.glob`; a missing file falls back to a colorful icon placeholder,
so no screen ever looks broken or empty while art is pending.

**Every file below is currently a generated PLACEHOLDER** (a soft gradient
card, a simple icon glyph, and a gray "placeholder — replace me" strip) - not
final art. Overwrite any of them with a real PNG of the same filename and it
picks up automatically, no code changes needed.

Note on sizing: these placeholders are drawn as a labeled "card" (image +
title + "placeholder — replace me" banner) sized for grid tiles like the
Practice Library and Today's Focus. When the same name is used as a small
~36px inline icon (e.g. next to an instruction card's title), the whole card
including its banner gets shrunk to fit - real replacement art for those
should be simple, cropped, transparent-background icon art rather than a
labeled card, so it still reads clearly at small sizes.

| Filename           | Used on                                                        |
|--------------------|------------------------------------------------------------------|
| balloon.png        | Warm-up / breathing step                                         |
| breathing.png      | Warm-up intro, Today's Focus (Home), Sustained Vowel Timer        |
| mirror.png         | Speech Mirror                                                     |
| lips.png           | Bilabials (Practice Library, Today's Focus)                       |
| tongue.png         | Alveolars (Practice Library, Today's Focus)                       |
| trophy.png         | Celebration step (grid contexts), Progress milestone card         |
| stars.png          | Celebration step                                                  |
| rocket.png         | Rocket Launch game                                                |
| duck.png           | Animal Voices / word practice                                     |
| pig.png            | Animal Voices / word practice                                     |
| moon.png           | Breath Challenge milestones                                       |
| rainbow.png        | Progress / streak milestones                                      |
| conversation.png   | Daily Conversation (Practice Library)                             |
| food.png           | Food (Practice Library)                                            |
| family.png         | Family (Practice Library)                                          |
| school.png         | School (Practice Library)                                          |
| numbers.png        | Numbers (Practice Library)                                         |
| difficult.png      | Difficult CLP Sounds (Practice Library)                            |
| map.png            | Sentence Builder (Today's Focus, Home)                             |
| help.png           | Help & Support hero                                                |
| glottal.png        | Target Phoneme Focus - Glottal Stops                               |
| pharyngeal.png     | Target Phoneme Focus - Pharyngeal Fricatives                       |
| hypernasal.png     | Target Phoneme Focus - Hypernasal Vowels, Nasal Resonance Indicator|
| voicing.png        | Minimal Pair Trainer - voicing contrasts (p/b, t/d...)             |
| place.png          | Minimal Pair Trainer - place contrasts (t/k)                       |
| nasaloral.png      | Minimal Pair Trainer - nasal/oral contrasts (m/b, n/t)             |
| detective.png      | Phoneme Error Breakdown                                            |
| treasure.png       | Treasure Hunt game                                                 |
| bubbles.png        | Bubble Pop game                                                    |
| animals.png        | Animal Voices game                                                 |
| parent.png         | Parent View header                                                 |
| clinician.png      | Clinician View header                                              |
| mouth-guide.png    | Word feedback articulation cue ("Press both lips together...")     |
| confetti.png       | Progress "new milestone" banner                                    |
| report.png         | SLP Progress Report                                                |
| speed.png          | Speed Challenge game                                               |
| builder.png        | Custom Practice Deck builder                                       |
| privacy.png        | Consent screen                                                     |

Once a real file is added, it is picked up automatically - no code changes
needed, `Illustration` re-resolves the glob on build.
