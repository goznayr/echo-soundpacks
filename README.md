# Echo Sound Packs

Community sound pack library and in-browser builder for [echo-dot-assist](https://github.com/Gamer92000/echo-dot-assist), the Home Assistant voice satellite firmware for rooted Amazon Echo devices.

Site: [https://echo.gosnay.co.uk](https://echo.gosnay.co.uk)

## What a `.soundpack` is

A pack is an uncompressed USTAR tar (`.soundpack`) that the Echo settings page imports under **Voice › Sound packs › Import**.

- `pack.json` **must** be the first entry: `{"hassmic_sounds":1,"name":"<Pack Name>"}`
- Each sound is `<id>.wav` for any subset of the 13 IDs: `wake`, `touch`, `mics_off`, `mics_on`, `volume`, `bluetooth_on`, `bluetooth_off`, `identify`, `drop_in`, `call_on`, `call_off`, `ring_in`, `ring_out`
- WAV: RIFF PCM format 1, mono, 16-bit little-endian, 48000 Hz
- Duration: at least 0.1 s; at most 2 s / 5 s / 30 s depending on the ID (`sound_own_check` in `sounds.c`)

## Starter library

Twelve original synthesized packs live in `public/packs/`:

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

Regenerate and validate:

```bash
python3 scripts/generate_packs.py
python3 scripts/validate_packs.py
```

## Web app

```bash
npm install
npm run dev
npm run build
```

The production build is a static Vite site (`dist/`) and deploys to Vercel with no server. The Sound Pack Builder and `.soundpack` Inspector process audio locally in the browser — nothing is uploaded to a server.

## Contribute

Open a pull request against [github.com/goznayr/echo-soundpacks](https://github.com/goznayr/echo-soundpacks) with your pack files, preview WAVs, and a `packs.json` entry. Run the validator before you submit.

## License

MIT. Starter sounds were synthesized for this repository.
