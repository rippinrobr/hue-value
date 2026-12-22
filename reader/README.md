# Color reader

Open a photo, tap a color, and read its hue, value and chroma. It works offline, needs no account, and photos never leave the device.

- **Hue** is the CIELAB hue angle: red near 30°, yellow 90°, green 150°, blue 290°.
- **Value** is lightness from 0 (black) to 10 (white).
- **Chroma** is CIELAB chroma divided by 5, which lands near Munsell's steps.

The color code is in `../packages/color`, and the gauges are in `../packages/gauges`.

```
npm install
npm run dev
npm run test:all
```

To test the live reader, run `E2E_BASE=https://color-reader.rippinrobr.workers.dev npx playwright test`.

Lint and formatting run from `../app`, with `npm run lint`.
