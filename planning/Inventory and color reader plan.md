# Inventory and color reader plan

Decided: one account for all the apps, and the color reader comes first. Nothing here is built yet.

Two new apps that work on their own and also feed Hue & Value's palettes:

- **Inventory:** the paints you own.
- **Color reader:** open a photo, tap an area, and read its hue, value and chroma.

## Recommendation

| | Its own app and address | Its own server |
| --- | --- | --- |
| Color reader | Yes, from the start | No. It's arithmetic on a photo, so it runs on the device |
| Inventory | Yes, from the start | Not yet. Its own module and database inside today's API, ready to move out |

A separate product needs its own app, its own data and clear edges. It doesn't need its own server on day one.

### Inventory as its own server: for and against

**For**
- It can be released, sold or shut down without touching Hue & Value.
- A fault in one doesn't take down the other.
- The separation can't erode, because the only way in is its API.

**Against**
- Sign-in lives in Hue & Value's database: access tokens are random strings checked against its `sessions` table. A second server would have to ask the first about each token, or sign-in would have to change to signed tokens.
- Everything operational doubles: two Fly apps (staging and production), a volume, backups, secrets, releases and monitoring.
- A change across both needs releases in the right order.
- Deleting an account has to reach every service.

### Keeping the move cheap

- Its own Go package and its own `/v1/inventory` endpoints, described in their own OpenAPI file.
- Its own SQLite file, which no other module opens. It stores user ids and catalog ids as plain values, not foreign keys.
- Hue & Value's app uses it only through those endpoints.

Move it to its own server when one of these is true: someone else will run or buy it, it needs its own release schedule, or its load affects Hue & Value.

## Shared pieces

- **`packages/color`:** sRGB, Lab, and hue, value and chroma. Moved out of `app/src/lib/engine`.
- **`packages/paints`:** the catalog, and the mixing engine that finds tubes for a color.
- **One account** for all the apps, using today's sign-in.

The apps stay in this repo, so one change can cover a package and everything that uses it.

## Color reader

- Open or take a photo, then tap. A circle of adjustable size averages the area, since a single pixel is mostly noise.
- Shows the reading on three gauges, each with its number and a short line saying what it means:
  - **Hue:** a needle on a color wheel.
  - **Value:** an arrow on a ladder from 0 to 10, in steps of the tapped color.
  - **Chroma:** a needle on a dial from neutral to strong, colored in the tapped hue.
  They use Hue & Value's own look, in light and dark.
- A swatch, its hex code and a plain name go with it.
- Keep several readings as a list, and copy or share it.
- Works offline with no account. The photo never leaves the device.
- The numbers come from Lab, which `packages/color` already has: the hue angle, lightness out of 10, and chroma scaled to roughly Munsell's steps. Munsell notation (`5YR 6/4`) needs the published renotation table. RIT's page has no clear license for it, so ask them before including it.
- A reading describes the photo, not the object: lighting and the camera shift it. The app says so. Tapping something known to be white or gray to correct the photo can come later.

## Inventory

- Add a tube by searching the catalog, or type in one it doesn't have.
- Each has a status: have it, running low, or out. Notes are optional.
- Views by medium and line, and a shopping list of what's low or out.
- Works offline and sends changes later, as palettes do now.
- Paints outside the catalog have no pigment data, so they're listed but can't be used in recipes.

## In Hue & Value

- **From inventory:** the paint picker and palette editor can show only tubes you own. A palette says what you're missing. Built-in palettes say which you can already mix.
- **From the reader:** tap colors in the study's photo, then get a palette of tubes that mix them, from what you own or from the whole line. It saves as an ordinary palette.

**Limit to know about:** a palette today uses tubes from one line, up to 6, but people own a mix of lines. The first version suggests tubes within one line. Mixed-line palettes would change the palette format, API and engine, so they get their own plan.

## Phases

Each is one or more PRs, shipped before the next.

1. **Shared packages.** Move the color and paint code, with no change in behavior. The golden cases prove it.
2. **Color reader.** The standalone app at its own address.
3. **Reader in Hue & Value.** Tap a color in a study, and suggest a palette from a line.
4. **Inventory API.** The module, its database and backups. Needs a release.
5. **Inventory app.** The standalone app, on the shared account.
6. **Inventory in Hue & Value.** "Only what I own", missing tubes, and palette suggestions from owned tubes.
7. **Later:** mixed-line palettes, then pastels and colored pencils.

## Open questions

1. Names and addresses. Subdomains of huevalue.com work until there are names.
