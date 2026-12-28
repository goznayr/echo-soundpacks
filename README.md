# Echo Sound Packs and Light Rings

Community sound pack library, light ring design library, and in-browser builder for [echo-dot-assist](https://github.com/Gamer92000/echo-dot-assist), the Home Assistant voice satellite firmware for rooted Amazon Echo devices.

Site: [https://echo.gosnay.co.uk](https://echo.gosnay.co.uk)

## What a `.soundpack` is

A pack is an uncompressed USTAR tar (`.soundpack`) that the Echo settings page imports under **Voice › Sound packs › Import**.

- `pack.json` **must** be the first entry: `{"hassmic_sounds":1,"name":"<Pack Name>"}`
- Each sound is `<id>.wav` for any subset of the 13 IDs: `wake`, `touch`, `mics_off`, `mics_on`, `volume`, `bluetooth_on`, `bluetooth_off`, `identify`, `drop_in`, `call_on`, `call_off`, `ring_in`, `ring_out`
- WAV: RIFF PCM format 1, mono, 16-bit little-endian, 48000 Hz
- Duration: at least 0.1 s; at most 2 s / 5 s / 30 s depending on the ID (`sound_own_check` in `sounds.c`)

## What a `.ringpack` is

A light ring theme pack is UTF-8 text with LF line endings. The Echo settings page imports it under **Lights › Designs › Import**. Open the pack and press **Use**.

The first line must be `hassmic ring pack 1`. Then:

- `name` (1..47 UTF-8 bytes), optional `author` (0..47) and `about` (0..199)
- optional `shot` of `halo`, `lineup`, `sequence`, or `trail`
- one or more `design` … `end` blocks: `name`, `leds 12`, `loop once` or `loop <k>`, then frames as `<ms>:RRGGBB` × 12
- `use <slot> <1-based design index>` or `use <slot> stock`

Slots: `listen`, `end`, `think`, `talk`, `error`, `timer`, `timer_short`, `volume`, `assist_volume`, `mute`, `unmute`, `dnd`, `identify`, `bt_pairing`, `call_out`, `call_in`, `call_live`, `call_end`. Country packs can also carry an optional `idle` (**Not in use**) design.

Listening designs point the talker accent at LEDs 10 and 11. Volume uses the first frame’s colours across the volume steps. Colours are as-seen sRGB; the Echo applies gamma 2.2 itself.

## Starter libraries

Twelve original synthesized sound packs live in `public/packs/`:

1. LCARS Bridge
2. Jarvis HUD
3. Quantum Leap
4. Soft Minimalist
5. Late-Night Whisper
6. Retro 8-Bit
7. Tactile Mechanical
8. Warm Analog
9. Cartoon Slapstick
10. Game Show
11. Sassy Droid
12. Cheeky Pub

Twenty original light ring theme packs live in `public/ringpacks/`:

1. LCARS Bridge
2. Jarvis Core
3. Quantum Leap
4. Aurora Borealis
5. Sunset Ember
6. Cyberpunk Neon
7. Late-Night Amber
8. Retro Arcade
9. Poland
10. Gibraltar
11. United Kingdom
12. Spain
13. United States
14. Ireland
15. Italy
16. France
17. Germany
18. Japan
19. Ukraine
20. Brazil

Packs 9–20 are the Countries collection of flag-themed light rings. On `/rings`, a **Not in use colours** switch adds a dim flag standby design to those packs; the same `.ringpack` download updates with the switch. `/builder` can turn that switch on or off and edit the 12 idle LED colours.

Regenerate and validate:

```bash
python3 scripts/generate_packs.py
python3 scripts/generate_ringpacks.py
python3 scripts/validate_packs.py
python3 scripts/validate_ringpacks.py
```

## Web app

```bash
npm install
npm run dev
npm run build
```

The production build is a static Vite site (`dist/`) and deploys to Vercel with no server. Sound pack mixing, `.soundpack` inspection, and `.ringpack` inspection or recolouring all run in the browser — nothing is uploaded to a server. The Setup Guide on the site summarises [echo-dot-assist](https://github.com/Gamer92000/echo-dot-assist) from that project’s README and wiki.

## Contribute

Open a pull request against [github.com/goznayr/echo-soundpacks](https://github.com/goznayr/echo-soundpacks) with your pack files and a `packs.json` or `ringpacks.json` entry. Run the validators before you submit.

## License

MIT. Starter sounds and light rings were made for this repository.
