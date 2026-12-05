# Choosing the medium: plan

Status: planned, not started. Work is tracked on [[Board]].

## Goal

A study starts by choosing what you're working with. The rest of the study fits that medium: which catalogs it offers, how values are reached, what the tips say, and what the sheet prints.

**In this iteration**

| Group | Media | How a value is reached |
| --- | --- | --- |
| Opaque paint | oil, water-soluble oil, acrylic, gouache | mixing tubes with white |
| Transparent paint | watercolor | diluting with water over the paper's white |
| Value only | charcoal, graphite | choosing the tool for each tone |

**Later, after inventory:** pastel pencils, pastel sticks, colored pencils.

**Brands:** Winsor & Newton, Gamblin, Rembrandt. The two existing water-mixable lines, W&N Artisan and Royal Talens Cobra, stay.

## Decisions so far

- The medium is the first thing chosen when building a study. The last one used becomes the default.
- Palettes are saved as they are now. A palette is a subset of what's in a catalog, not the whole inventory. Its line decides its medium.
- Charcoal shows the photo as tones, and each tone names the charcoal to use. Lightest to darkest: vine, willow, charcoal pencil, compressed stick.
- Graphite grades: 2H, HB, B, 2B, 4B, 6B, 8B.
- Both artists' and student lines are offered (student: Winton, Cotman, Galeria, Gamblin 1980, Van Gogh), and each painter chooses which lines they see.
- Gouache includes Talens Gouache as well as W&N Designers Gouache.
- No painted swatches for now. The gouache and watercolor models start from published guidance and can be tuned later.
- Pastels wait until inventory is running.

## What exists today

- `Medium` is `'oil' | 'acrylic'`, and `oil` really means water-mixable oil. The API's `PaintingMedium` enum and the account settings use the same two values.
- Both catalog lines (`artisan`, `cobra`) are water-mixable oil. Acrylic borrows them and changes only the drying shift (+3 lighter), tips and labels.
- `BrandId` is `'artisan' | 'cobra'`. Built-in limited palettes (`LIMITED_PALETTES`) list their tubes per brand id.
- Paint colors come from pigment codes (`data/pigments.json`), mixed with Kubelka–Munk. A new line needs each color's pigment codes, plus any pigments not in the table yet.
- The medium is a setting today (Settings → "Your paint"), not part of building a study.

## Research

### Water-soluble oil
The same thing as water-mixable oil. It mixes like oil, and only the tips differ: thin and clean up with water, use water-mixable mediums. → **Reuses everything.**

### Oil
Mixes the same as water-mixable oil. The tips differ: solvent or odorless mineral spirits for cleanup, linseed oil or alkyd mediums, fat over lean. → **Needs new catalogs.**

### Acrylic
Dries darker, which the app already corrects for. → **Needs real acrylic catalogs instead of the borrowed oil tubes.**

### Gouache
- Opaque. It mixes with white like oil.
- It shifts value as it dries, in both directions: **lights dry darker and darks dry lighter.** Halftones are the hardest to judge. Sources give no exact amount, so the shift has to be measured or tuned. ([Wikipedia](https://en.wikipedia.com/wiki/Guache), [International Artist: Five problems with gouache](https://www.internationalartist.com/issues/144/Five-Problems-with-Gouache), [Jess Chung, Skillshare](https://www.skillshare.com/en/classes/beginners-guide-to-gouache-learning-control-of-water-blending-layering-and-more/1510136344))
- It re-wets, so the tips should say to keep layers thin and lay the lights last.
- → **Opaque mixing with a value-dependent drying shift.** The wet mix is set lighter for light targets and darker for dark ones.

### Watercolor
- **No white paint.** The lightest values are untouched paper, and every other value comes from how much water is in the wash. ([Little Coffee Fox: value scales](https://littlecoffeefox.com/watercolor-value-scales/), [Yosemite Conservancy value lesson](https://yosemite.org/wp-content/uploads/2020/04/Watercolor-Series-1-of-4-Value-Printable-Instructions.pdf))
- Painters plan a value scale per pigment, usually 5 steps, and reserve the paper for the lightest step.
- The darkest value is limited by the pigment's masstone, so some pigments can't reach the darkest tones.
- Too much water looks washed out, which argues for fewer, clearly separated steps.
- → **A different recipe model.** A recipe is a pigment mix plus a wash strength, for example "pale wash: a little paint, lots of water", not parts of white. The lightest zone says "leave the paper white". Kubelka–Munk handles a transparent layer over a substrate, so the engine can model this as a thin layer over paper. That needs to be checked against real value-scale swatches.

### Charcoal
- **Compressed charcoal** (powder plus binder) gives the deepest blacks and is hardest to erase. It comes in hard and soft grades, as sticks and pencils.
- **Vine and willow** are burnt twigs: soft, light and easy to lift. They suit the lighter, reworkable tones.
- Sources disagree on whether vine or willow is darker. Jackson's and Painters Online say willow is softer and darker, and Wikipedia says the reverse. ([Jackson's: a guide to drawing](https://www.jacksonsart.com/en-us/a-guide-to-drawing), [Painters Online](https://www.painters-online.co.uk/tips-techniques/drawing/articles/back-to-black-how-to-use-charcoal/), [Wikipedia](https://Www.Wikipedia.org/wiki/Charcoal_(art)), [Grumbacher](https://grumbacher.chartpak.com/blog/basics-of-willow-and-vine-charcoal))
- **Tone → charcoal mapping (decided)**, lightest to darkest:
  1. paper: no mark, or lifted with a kneaded eraser
  2. **vine**: slightly lighter and softer than willow, for the light grays
  3. **willow**: light to middle grays
  4. **charcoal pencil**: middle to dark grays, close behind compressed sticks
  5. **compressed stick**: the darkest darks
  With more tones than types, neighboring tones share a type and differ by pressure (light, medium, firm).

### Graphite
- Grades run from 9H (hardest, palest) to 9B (softest, darkest). Lights use H grades with light pressure, middles use HB to 2B, and darks use 3B or 4B up to 9B with firm pressure. ([W&N: pencil grades](https://winsornewton.com/blogs/guides/how-to-understand-pencil-grades), [Austin Gallery](https://www.austingallery.org/blog/pencil-hardness-scale), [Dick Blick](https://www.dickblick.com/learning-resources/how-to/choose-drawing-pencil/))
- Grades aren't standard across brands, and pressure matters as much as grade.
- → **Set (decided):** 2H, HB, B, 2B, 4B, 6B, 8B, each tone getting the nearest grade plus a pressure.

### Brands by medium

| Medium | Winsor & Newton | Gamblin | Rembrandt (Royal Talens) |
| --- | --- | --- | --- |
| Oil | Artists' Oil Colour, Winton | Artist's Oil, 1980 | Rembrandt Oil; Van Gogh (Royal Talens student) |
| Water-soluble oil | Artisan (have) | none | none (Royal Talens Cobra, have) |
| Acrylic | Professional Acrylic, Galeria | none | Rembrandt Acrylic; Van Gogh (Royal Talens student) |
| Watercolor | Professional Watercolour, Cotman | none | Rembrandt Watercolour; Van Gogh (Royal Talens student) |
| Gouache | Designers Gouache | none | none; Talens Gouache (Royal Talens) is added |
| Charcoal | Willow charcoal; Studio Collection charcoal pencils (soft, medium, hard) | none | none |
| Graphite | Studio Collection graphite pencils | none | none |

Gamblin also makes FastMatte alkyd oils. Charcoal and graphite don't need brand catalogs, because the tool types are the same across brands.

Sources: [Royal Talens: Rembrandt](https://www.royaltalens.com/pages/rembrandt), [Royal Talens brands](https://royaltalens.com/en/brands), [Gamblin Artist's Oil chart](https://artsupplies.co.uk/files/files/Gamblin_Artists_Oil_Colour_Chart_for_web.pdf), [Gamblin 1980 chart](https://www.jerrysartarama.com/media/pdfs/gamblin/gamblin-1980-oil-paints-color-chart.pdf), [W&N Studio Collection charcoal](https://winsornewton.com/products/studio-collection-charcoal-pencil-x6-assorted), [Cass Art: W&N drawing](https://www.cassart.co.uk/brands/winsor-newton/drawing/)

## Plan

Each phase is one or more PRs, and each item is a card on [[Board]]. The API goes first wherever the app needs it, because the app can't merge until the API is tagged (`npm run api:released`).

### Phase 1: the medium model
1. **Engine:** `Medium` becomes `oil | water-mixable-oil | acrylic | gouache | watercolor | charcoal | graphite`, with a `MEDIA` table giving each one's group (opaque, transparent, value-only), label, drying shift and tips.
2. **API (done, #30 and #31):** `PaintingMedium` is `oil, water-mixable-oil, acrylic, gouache, watercolor, charcoal, graphite`, the same ids as the engine. `oil` is traditional oil. Before v0.4.0 it meant water-mixable oil, so migration 0007 moves saved settings to `water-mixable-oil`.
3. **App settings and sync:** send and read `water-mixable-oil`, and move the device's stored `oil` to it. **Ship it with the v0.4.0 release:** push the tag, then merge the app straight after. Until the app ships, it still sends `oil` for water-mixable oil, which v0.4.0 reads as traditional oil.

### Phase 2: medium first
4. **New first screen** when starting a study: pick the medium, then the photo. The last choice is pre-selected.
5. **Steps follow the medium:** paint media keep Values → Palette → Mix. Value-only media show Values with the tool for each tone, and no Palette or Mix step.
6. **Settings page:** "Your paint" becomes the default medium for new studies.

### Phase 3: value-only media (no catalog data needed)
7. **Charcoal:** tones on the photo, each with vine, willow, charcoal pencil or compressed stick and a pressure, using the mapping above.
8. **Graphite:** the same with pencil grades.
9. **Sheet and PDF** for value-only media: the tone map plus a tool legend.

### Phase 4: catalogs by medium
10. **Catalog shape:** a line names its brand and medium. `BrandId` becomes a line id, `brands.json` becomes lines, and `/v1/lines` can filter by medium.
11. **Oil:** Gamblin Artist's Oil, W&N Artists' Oil Colour, Rembrandt Oil. Transcribe names and pigment codes from the makers' charts and add missing pigments to `pigments.json`.
12. **Acrylic:** W&N Professional Acrylic, Rembrandt Acrylic. Acrylic stops borrowing the oil tubes.
13. **Student lines:** Winton, Gamblin 1980, Galeria, Van Gogh oil and acrylic.
13a. **Choose your lines:** a setting listing every line, grouped by medium, where the painter ticks the ones they want to see. Only ticked lines appear in studies, the palette editor and public palettes filters. It's saved with the account's settings (API field, so it rides on a release), and new accounts start with every line ticked.

### Phase 5: gouache
14. **Gouache catalogs:** W&N Designers Gouache, Talens Gouache.
15. **Drying shift by value:** lights mixed lighter, darks mixed darker. It starts from a modest default and can be tuned later.
16. **Gouache tips.**

### Phase 6: watercolor
17. **Wash model:** paint over paper with a wash strength instead of white. It starts from published value-scale guidance and can be tuned later.
18. **Recipes and tips:** "leave the paper white" for the lightest zone, wash strengths for the rest, and a warning when a pigment can't reach the darkest tones.
19. **Catalogs:** W&N Professional Watercolour, W&N Cotman, Rembrandt Watercolour, Van Gogh Watercolour.

### Phase 7: palettes per medium
20. **Palette step and My palettes** show the palettes of the study's medium.
21. **Editor:** the brand choice becomes a line choice filtered by medium. "Same paint in another line" matching works within one medium.
22. **Built-in palettes** (one color, Zorn, primary, warm/cool) get tubes for each new line. Watercolor versions have no white.

### Phase 8: checks
23. **Golden cases** for each medium, alongside the existing still-life cases.
24. **End-to-end:** start a study in each medium and reach its sheet.

## Open questions

None right now.
