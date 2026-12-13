# Minimal design: plan

Source: design **H. Minimal** in the "Hue & Value redesign" artifact (frames H1–H15, HW1–HW2, and their dark versions HD and HWD). Summed up as "type, space and the picture; one black button per screen".

It replaces today's field-notebook look (graph paper, handwriting fonts, taped-in photo, pencil-circled choices) everywhere. Each task below is one PR. The cards on [[Board]] are tagged `#design`.

## What the design sets

- **Type:** Inter only. Titles 36px semibold with tight tracking; body 16–17px; secondary text 13–15px.
- **Color, light:** page `#ffffff`, text `#111111`, secondary `#6b6b6b`, rules `#ececec`, fills `#f5f5f5`.
- **Color, dark:** page `#0f0f10`, text `#f2f2f2`, secondary `#a3a3a3`, rules `#262628`, fills `#1c1c1e`, swatch rings `rgb(255 255 255 / 0.14)`.
- **One primary action per screen:** a black pill button 56px tall (white in dark mode). Everything else is a text link.
- **Choices:**
  - long ones are list rows with a check mark
  - short ones are words with the chosen one underlined
  - the tone count uses round − and + buttons
  - on/off settings use a toggle switch
- **Panels:** full-height sheets with a title, and Close or Done at the top right.
- **Touch targets:** 44px everywhere.

## Tasks

### 1. Foundation: tokens, Inter, and removing the notebook look
- Self-host Inter, since the app works offline; the design loads it from Google Fonts. Drop the handwriting and notebook fonts.
- Replace the theme variables with the light and dark tokens above.
- Remove the graph paper, the tape, and the pencil styles.
- Every screen will look plain but still work at the end of this task.

### 2. Shared components
- Primary pill button and text link.
- `Choice` in two forms: list rows with a check, and underlined words.
- Round − and + stepper, replacing `Counter`.
- Toggle switch.
- Sheet layout for panels (`Overlay`), with Close or Done.

### 3. Study header and step progress
- Back and forward chevrons around "Step 3 of 4 · Values".
- A row of thin bars under it, one per step, filled up to the current step. Each bar is a 44px tap target.
- It replaces the handwritten step bar in `StudyShell`. Charcoal and graphite show "Step 2 of 2".

### 4. Start screen (H1)
- "Hue & Value" at the top left; Sign in and the settings icon at the top right.
- Title: "What are we creating today?"
- "Working in": the media as check-mark rows, with a one-line note under them that changes with the medium.
- "Choose a photo" as the black button. Under it, the links "Take a photo" and "Try the example", then "Photos stay on this device."
- "Take a photo" isn't new: the app already opens the phone camera from the start screen, so it stays, as a link.

### 5. Palette step (H2)
- Title: "Pick a palette", with "W&N Artisan, plus white" under it.
- Rows show each palette's pigment codes.
- "Yours" lists saved palettes, with an "All" link.
- "Continue" as the black button.

### 6. Values step (H3)
- The picture runs edge to edge, with an enlarge button on it.
- Photo / Values / Mixes as underlined words. Mixes is today's "paint" view: the picture in the mix colors.
- The tone scale becomes one rounded bar.
- "5 values · Fewer makes a bolder study" with − and +.
- The link "Adjust contrast and brightness" opens the Adjust panel.
- "See the mixes" as the black button.

### 7. Adjust panel (H7)
- One sheet holding Tones (Fit the photo or Even steps), Contrast, Brightness, and "Brighten one area" with its slider.
- Done closes it.

### 8. Mixes step (H4)
- Title: "Your mixes", with the paints under it.
- Numbered rows: the recipe in large type, then "Value 6.0 · 24% of the picture".
- "Darkest with: its darkener / its partner".
- A hint line.
- "Save painting sheet" as the black button.
- Links: "Paints to set out" and "New study".

### 9. Charcoal and graphite values (H5)
- The values step with the tool rows: tool name, then the pressure.
- "Save painting sheet" as the black button, and the link "What to set out, and tips".

### 10. Color picker (H6)
- Sheet titled "Choose a paint", with a search box for name or pigment.
- Rows show the paint name and its pigment codes.
- "Use French Ultramarine" as the black button.

### 11. Paints and tips (H8)
- "Before you paint": each paint with a short use note ("In all 5 mixes", "Only for the darkest"), then "Tips".

### 12. Settings (H9)
- "New studies start in", Brand, and Appearance as underlined words. The medium is "Water-mixable oil", as in the rest of the app, not H9's "Oil (water-mixable)".
- "Remember my palette" as a toggle.
- Footnote: "Saved on this device. Signed in, your settings follow you."

### 13. Sign in and account (H10, H11)
- Sign in: one sheet that switches between sign in and create account, with filled 52px fields and "Forgot your password?".
- Account: initial, name and email; rows for My palettes (with a count) and Public palettes; Change your name; Sign out.

### 14. My palettes and the palette editor (H12, H13)
- List rows with pigment codes, kind, line, and sync state ("shared", "not sent yet").
- An offline notice at the top, "Browse palettes others share", and "New palette".
- Editor: Name; Line and Kind as underlined words; tube rows with main, darkener and partner, and remove; "+ Add a tube"; a "Share publicly" toggle; "Save"; "Delete palette".

### 15. Public palettes (H14)
- Search, and a filter: Any, One color, Limited.
- Rows with pigment codes, who shared the palette, and a Copy / Copied button.
- "Show more".

### 16. Painting sheet (H15)
- The sheet viewer: "Save PDF" as the black button, with "Save image" and "Copy as text".
- The saved sheet and PDF restyled to match: Inter, white page, no graph paper or handwriting.

### 17. Wide windows (HW1, HW2)
- The picture fills the left; the step sits in a column on the right.
- A top bar with Hue & Value, New photo, Account and Settings.
- On the values step, Contrast and Brightness sit in the column, not a panel.

### 18. Dark mode pass (HD, HWD)
- Check every screen against its dark frame. Appearance (Match device, Light, Dark) keeps working.

### 19. Tests and checks
- Update the end-to-end tests to the new labels and roles.
- Take a screenshot of every screen in light and dark, phone and wide, and compare them with the frames.
- Run an accessibility pass: focus order, live regions, and 44px targets.

## Decisions

- **Saved sheet and PDF:** go minimal, like the rest.
- **Picture views:** Photo, Values and Mixes. Mixes shows the picture in the mix colors, as "paint" does today.
- **Take a photo:** first noted as new and put in the backlog, but the start screen already had it. It stays, as a link (task 4).
- **Medium name:** "Water-mixable oil".
- **Rollout:** screen by screen. Each task merges to main and goes live on its own, so the app mixes the two looks for a while. Tasks 1 to 3 (foundation, components, header) go first, and every screen after them should work in both looks until its own task lands.

## Questions

None right now.
