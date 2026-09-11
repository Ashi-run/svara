# Illustration assets

Drop the real PNG/SVG art here using these exact filenames. `Illustration.jsx`
(`src/components/Illustration.jsx`) tries to load `./​<name>.png` from this
folder via `import.meta.glob`; if the file isn't here yet, it renders a
colorful placeholder (a soft blob in the current zone color + a Lucide icon)
so no screen ever looks broken or empty while art is pending.

Expected filenames (referenced from code today):

| Filename            | Used on                          |
|---------------------|-----------------------------------|
| balloon.png         | Warm-up / breathing step          |
| breathing.png       | Warm-up intro                     |
| mirror.png          | Speech Mirror                     |
| lips.png            | Sound Target step (bilabials etc.)|
| tongue.png          | Sound Target step (alveolars etc.)|
| trophy.png           | Celebration step                  |
| stars.png           | Celebration step                  |
| rocket.png          | Breath Challenge game             |
| duck.png            | Animal Voices game                |
| pig.png             | Animal Voices / word practice     |
| moon.png            | Breath Challenge milestones       |
| rainbow.png         | Progress / streak milestones      |

Once a real file is added, it is picked up automatically - no code changes
needed, `Illustration` re-resolves the glob on build.
