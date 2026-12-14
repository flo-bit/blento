# atmo.page · 15-minute test sprints

Start with 01. If you have a disposable sign-in, do 02–05 next. Otherwise jump to 06. The first five cover the release-critical journey. The rest can be split across days. Each sprint is a timebox, not a deadline: stop after 15 minutes, mark unfinished checks and pick up there next time.

- Spend 2 minutes setting up, 10 testing, 3 recording what happened. First try without help. If you have to hunt for a control, note where you looked first, even if it worked.
- Guest = /edit/try on the test build. Use a separate browser profile with no valuable draft. Keep the same origin and profile when reloading. A fresh start means a new disposable profile, never clearing personal browser data.
- Signed in = /edit on an isolated test network with the fixed Kit, disposable accounts and publishing enabled. Never use your real site. Guest mode alone cannot prove signed-in recovery. If no test account or service is available, mark blocked, not passed.
- Bring a portrait, a wide landscape, a transparent PNG, a second distinct photo, a valid example link and a paragraph of text. Use fictional names and non-sensitive images. For phone tests use a reachable test build; a phone’s localhost is not your Mac.
- For a failure, record sprint and step, browser/device, guest or signed in, last action, expected vs actual and a cropped screenshot. Do not include passwords, login redirects, tokens or personal data. Stop on lost work, unintended publication or the wrong account. Do not publish over a failure to try to fix it.

## 01 · Build a draft without signing in

Guest · Fresh profile. Keep this draft for 02.

- [ ] Choose Bento under Basics, change the accent and start editing. You can get to a blank Grid without an account or sample content.
- [ ] Add a Text card reading “Morning studio”, a link titled “Work” and a photo. Set a site picture in the gear. Each edit happens on the intended object.
- [ ] Preview at both sizes, then return to Edit. The picture, text, order and link are right. The canvas returns to the same scroll position.
- [ ] Wait for local saving, reload, then close and reopen the tab. All four items survive, including both images.
- [ ] Open Publish and back out. You’re asked to sign in, no address is reserved and the draft is still there.

## 02 · Sign in and import with consent

Signed in · Start from 01 on the same isolated test origin. If you did 01 on a guest-only server, repeat it on the sign-in server first. Use a fresh, empty test account A and a separate signed-out viewer.

- [ ] Start sign-in from Publish, cancel at consent and return. The guest draft still opens and nothing is public.
- [ ] Sign in again and approve. The editor identifies A and offers the expected draft; it does not silently import or publish it.
- [ ] Choose Use this draft. Check both images, link destination, wording, color and Preview. Guest placeholders and example content are absent.
- [ ] Undo the import, then Redo from the starter. The complete draft comes back once. Reload while signed in. You still see the imported draft without a conflict.
- [ ] Press Cmd/Ctrl+S. It must not publish. In the signed-out viewer check that A has no newly published page.

## 03 · Undo, Redo and cancelled gestures

Signed in · A draft with a Grid and an uploaded image. Use the editor history buttons, not text-field Undo. End each gesture before reloading.

- [ ] Create a Text card called “Keep me”, leave the field and wait a moment. Remove it with ×, Undo, wait and reload. Exactly one “Keep me” returns.
- [ ] Remove it again, Undo, Redo, then reload. It stays removed. Recreate it for the next steps.
- [ ] Drag a card toward another position, press Escape before releasing, then reload. Original position and neighbor order survive. Repeat with a resize.
- [ ] Change text in a few quick bursts, leave the field, Undo, and note the visible wording. Reload. It matches exactly, not the last typed text.
- [ ] Move a pending photo between compatible sections or pages, Undo and reload. There is one usable image in the original place; no empty duplicate or missing upload.

## 04 · Publish a photo and reopen

Signed in · Empty or unpublished A. Use an isolated address only if offered. Capture the Preview first.

- [ ] Add a new photo, zoom and pan to a recognizable detail, finish the crop and edit its caption or alt text where offered. Wait, reload and verify the pending image.
- [ ] Click Publish explicitly. Wait for Published, then reload the editor twice. No stale-draft, Reapply or Overwrite prompt; no duplicate cards or pending upload.
- [ ] Open the test site as a signed-out visitor in a different profile. Compare image detail, site picture, text and link to Preview. No editor tools or local-only image placeholders.
- [ ] Replace the photo with a visibly different one. Check the old crop doesn’t carry over. Publish, close the editor and reopen. Only the replacement appears, without a false conflict.
- [ ] Remove a card, publish, then Undo before closing the editor. Reload. The restored card is an unsaved draft; the visitor still sees the published deletion.

## 05 · Type while saving and retry safely

Signed in · A published test site. Use a slow local connection if available. If the save completes before you can type, leave that check unverified.

- [ ] Add a large photo and label another card “Version one”. Publish. While the save is visibly running change that label to “Version two” and leave the field.
- [ ] After completion check the visitor site and reload the editor. Visitor sees one, editor sees two. The uploaded photo survives, with no conflict or duplicate.
- [ ] Publish again. Both views now show two. Reload again: nothing pending, no missing photo.
- [ ] Make another change, take only the test tab offline and try publishing. It must not report success. Reconnect before reloading. Confirm the draft is still editable and the visitor version didn’t change.
- [ ] Retry once online. The published result and reopened editor agree, with one copy of each item.

## 06 · Start from a template

Guest · Fresh profile. Try the first half on a short phone if possible.

- [ ] Browse Basics and Templates. Photography, Portfolio, Product, Scrapbook, Personal and Magazine are discoverable; Start editing stays reachable at 320 × 568.
- [ ] Switch choices, then start Portfolio. Undo back to the starter and Redo. You get one Split, Gallery and Timeline, in order.
- [ ] Preview before entering anything. Empty sections are explained rather than published as sample writing or pictures.
- [ ] Fill the three sections with one real entry each. Preview reads like a site, not an editing form. Reload and verify your work.
- [ ] In another fresh profile, try a different template without reading the guide. Record what you expected to click first and what felt confusing.

## 07 · Guest draft safety across tabs

Guest · Disposable draft only. Two tabs, same browser profile and origin. Close stale tabs when done.

- [ ] Open the same saved draft in tabs A and B. Change the title in A, then open Publish to check the local save. Close it without signing in. Change a different item in B. B must warn, not silently replace A.
- [ ] In B decline reloading. You can still see and copy the unsaved work. Accept reload; A’s latest title returns.
- [ ] In B open Discard local draft but don’t confirm. Change A again and wait. Confirm in B. It must refuse to discard the newer draft.
- [ ] With B stale, try to continue to sign-in. It must not hand off an old draft. Reopen the latest version and verify the image bytes still display.
- [ ] In one current tab try editing a link title. Escape restores the original; Cmd/Ctrl+S commits the next edit locally without publishing. Reload to verify.

## 08 · Grid, writing and keyboard

Guest · Bento with two Text cards, a Heading and a Link.

- [ ] Click in the middle of a sentence and type. The caret lands at the click; the card and page do not jump. Select words and format only those words.
- [ ] Tab to a different card. Enter or F2 edits it, Escape returns to the card, Space opens settings. A second Escape closes settings without deleting anything.
- [ ] Duplicate the focused card with Cmd/Ctrl+D. Copy selected words normally, then copy and paste a whole card outside text editing. Only the intended content is duplicated.
- [ ] Resize and move cards using handles. Compare four guide columns on desktop and two on phone. Cancel one drag and Undo one completed drag. No gaps or collisions appear below.
- [ ] Drag the text-size control. Undo once. Fill a small card with long prose, scroll it to its final line and check that all words are readable in Preview.

## 09 · List and card settings

Guest · New List or compatible Grid. Do not force a conversion when the editor says the content is incompatible.

- [ ] Add Heading, Text, Link, Button, Clock and Countdown. Check long copy, timer labels and the profile fit naturally at phone width.
- [ ] Reorder rows by handle and keyboard. Change a link’s background and another card’s color independently. Undo one change; the other remains.
- [ ] Set a clock zone and a countdown near the current time. Compare Preview to the intended time and watch what happens when the countdown ends.
- [ ] Convert compatible content to Grid and back. Check text, order, colors, media, links and timers after reload. Incompatible content must not silently disappear.
- [ ] Set the profile position manually, switch pages and return. It stays where you put it rather than snapping to a default.

## 10 · Photos, links and framing

Guest · List with a portrait and a wide landscape. Check one Grid image too.

- [ ] Add both files. Original proportions are preserved in List. Try Square, Landscape, Portrait and Banner, then Original.
- [ ] Crop a photo on the image. Pan, zoom, use arrow keys and finish with the checkmark. The card doesn’t move. Undo restores the previous framing.
- [ ] Try Escape during a pan and Reset after a zoom. Compare the source in fullscreen where offered. Cropping must not trim the file itself.
- [ ] Try a link image both inset and as a background. Crop it and upload a custom icon. Preview and reload retain the correct image, icon and URL.
- [ ] Crop the profile picture independently. Replace the source, then Undo. Check the site picture is not accidentally cropped or replaced by another photo.

## 11 · Pages, menus and headers

Guest · Start with a single page and no external links.

- [ ] Open Pages. There’s no pointless menu membership choice yet. Name a new page “Studio notes” before creating it. Verify the path reflects the name.
- [ ] Give it a custom navigation label “Journal”, then rename the page. Journal stays. Rename a different page with a default label; its label follows the title.
- [ ] Reorder links, add an external link and remove a page from the menu. Check both pages and phone Preview. Removing a menu entry does not delete the page or make it private.
- [ ] Change the header, then add a page and check it inherited the navigation above the profile. Try a page-only exception. Change or hide a profile independently.
- [ ] Undo a header change and reload. Long labels wrap or remain usable; links go to the right page without leaking editor controls.

## 12 · Sections and surfaces

Guest · Start Simple, then switch to Advanced in Sections.

- [ ] In Simple, add a sticker and a background photo. Neither occupies a content slot. Add opens and closes cleanly; adding extra sections requires Advanced.
- [ ] Search for Quote and Divider. Insert between existing sections and drag to reorder. Check the outline, keyboard ordering, Undo and Preview.
- [ ] Click or tap empty section space. No settings should open. Right-click the space or use the palette for backgrounds. Change width, paper color, gradient, texture, gap and overlap. Undo a drag once. Text clicks still edit text rather than opening appearance settings.
- [ ] Crop the section background and adjust contrast. Give a second section its own image. Reorder them, replace one background and remove the other. Undo and reload. Each image stays with the right section.
- [ ] Try returning a multi-section page to Simple. No authored content may vanish. Preview doesn’t have a large empty strip between Grid and the next section.

## 13 · Type, color and sharing a layout

Guest · Two disposable browser profiles. Use a page with unique text, a photo, a link and a sticker.

- [ ] Try a font pair, then change title and body fonts separately. Adjust tracking, leading, text width, corners and button treatment. Check long copy on a phone.
- [ ] Try light, dark and a vivid accent. Selection, hover, controls and authored links remain readable. Surprise me changes the palette coherently; one Undo reverses it.
- [ ] Under Icons & sharing, set a favicon and Open Graph image. Reload, reset each separately and check the profile picture is unchanged. Opt into layout sharing and copy the layout link. Open it in the other profile. Nothing is imported without consent.
- [ ] Accept into an existing guest draft. A new page appears; original work remains. Check the structure, positions and typography, but no donor writing, pictures, stickers, URLs, profile or feed choices.
- [ ] Check the recipient has not inherited sharing or hidden navigation unexpectedly. Reload, then check both drafts independently.

## 14 · Hero, Split and storytelling

Guest · Product template or Advanced with Hero and Split.

- [ ] Write a long heading, body and action label directly on Hero. Add a photo. Try an invalid action URL, then a valid one; only the safe link works in Preview.
- [ ] Drag the Split boundary. Cancel once, then complete a drag. Check the text reflows and Undo is one step. Swap sides and inspect phone order.
- [ ] In phone layout change only the Hero crop and text position and the Split crop. Compare desktop, then Use shared. Desktop remains unchanged.
- [ ] Add two Accordion items and two Timeline entries. Reorder, delete and Undo. Titles, dates and answers stay paired after reload.
- [ ] Preview both sizes. Expand and collapse an answer, follow the action and return. Check readability over the brightest area of the photo.

## 15 · Gallery stress test

Guest · Photography template. Use a batch of at least nine images or repeated files, with different first and last photos.

- [ ] Add the batch and caption the first and last. Reorder, Undo and reload. Check order, captions and original proportions.
- [ ] Try Grid, Masonry and Justified. Adjust the visible geometry controls. Short rows fill sensibly, and no card changes identity when columns change.
- [ ] Select the first photo and scroll down to the actions. Thumbnail and number identify the right target. Replace it, Undo, then test deletion and Undo.
- [ ] In Filmstrip and Slideshow, pan a cropped photo, then finish. Swiping the rail should not change the crop. Check fullscreen next, previous and close.
- [ ] On a narrow screen use a 3:1 banner. Tap both ends of Zoom, Reset and Done. No tap should trigger another button or move the Gallery.

## 16 · Composition, Carousel and Marquee

Guest · Advanced with Grid, Gallery, List and Carousel. Add a second page.

- [ ] Drag a pending photo between compatible sections. Cancel once and finish once. The destination doesn’t jump. Undo restores the original slot without a duplicate.
- [ ] Right-click a card or press Shift+F10. Move one item to the second page and copy another. Edit only the copy. Reload; check both pages, captions and framing. An incompatible target must not eat the item.
- [ ] Paste a safe URL and an image from the clipboard. Pasting inside text editing should behave like normal text editing, not unexpectedly add a card.
- [ ] Put a heading, formatted text, a link and a photo in Carousel. Edit on the actual cards, then swipe or scroll in Preview. Links and photos are usable.
- [ ] Add Marquee text and a linked image. Check pause, keyboard access and reduced motion. You can still reach every item without animation.

## 17 · Page stickers

Guest · Simple page with one photo and a text card. Use starter art and a transparent upload.

- [ ] Place a starter sticker by tap and another by dragging from the picker. Upload your PNG. Confirm no extra section or automatic Advanced mode.
- [ ] Move, rotate, resize and switch layers. Check snap guides, bypass snapping with Alt on desktop and Undo once per gesture. Recover a sticker behind content.
- [ ] Pin over a card. Move the card and compare Preview. Unpin and move the card again. The sticker should follow only when pinned.
- [ ] Pin to a static Gallery photo, then try a Filmstrip section. Check the former against the photo and the latter against the rail, not a moving slide.
- [ ] At 320px rotate a tiny sticker near an edge. Delete, layer, pin when applicable, rotate and resize remain separate. Change phone placement; desktop stays independent after reload.

## 18 · Collage, Zine and sticker sheets

Guest · Scrapbook or Advanced. Use an uploaded image and a short line of type.

- [ ] In Collage add text, a photo and a sticker. Rotate, resize and layer them. Tap rotated text to edit it; drag its handle to move it. Undo each gesture once.
- [ ] Crop the rotated image. The photo pans within the layer rather than moving the whole layer. Check reordering from the context menu and verify the crop after reload.
- [ ] In Zine check both covers, add a spread and drag thumbnails to reorder pages. Pin artwork to the paper. Turn pages and use fullscreen on a phone; editor controls never become part of the paper.
- [ ] Check there’s no new Stickers section. Add a sticker inside the Zine and a free page sticker. Only the former should turn with its page.
- [ ] Check large letters, edges, tiny-text warnings and stacked controls at phone width. Note any artwork that bleeds or disappears unexpectedly.

## 19 · Social, contact and community

Guest · Use fictional URLs, a test contact and only existing public fixtures; never post a reply.

- [ ] Add three social URLs. Verify automatic icons, then upload one override. Reorder, align, remove and add via the icons. Compare wrapping in Edit and Preview.
- [ ] Add a Contact card with made-up details. Download its contact file and check the values without importing it into your real contacts.
- [ ] Add Neighbors and a Webring with different destinations. Reorder and check previous, next and external links on desktop and phone.
- [ ] Make a Website button, export it and check the artwork and destination after reload. Add a Now update, Quote and Divider and check their spacing.
- [ ] Connect Guestbook to a permitted existing post. Inspect the empty or unavailable state. There must be no automatic public reply or invitation.

## 20 · Live lists and content sources

Service · Use a test account with known posts, a publication, events and a permitted RSS fixture. Guest setup can test controls, not fetched results.

- [ ] Combine a publication, general posts, events and RSS. Set small per-source and combined limits. Check source labels, chronological order, duplicates and total count against the fixtures.
- [ ] Add live cards to Grid and List. Reorder them, edit their sources and pin an event. Check a linked Grain gallery next to manual photos. Other cards stay intact.
- [ ] Try a duplicate, a malformed URL and an unavailable source. Cancel changes. Good sources and existing cards must survive; empty or failed data should be understandable.
- [ ] Reload and compare Preview and the test site after a deliberate publish. Live entries link to their sources and are not directly editable as authored text.

## 21 · WebTiles and external media

Service · Use approved test apps and media URLs only. Preview can contact third parties. Repeat in Safari if available.

- [ ] Search for a WebTile and try pasting its canonical store URL. In Edit it stays a static, draggable card. Replace it and Undo.
- [ ] Preview. A visible supported app starts without an initial Play tap. Scroll past it and type outside it. It must not steal focus or trap scrolling.
- [ ] Stop, resize the view and return. The app stays stopped until restarted. Try three tiles, then switch tabs and return. Check audio, restart, Back and outgoing-link confirmation.
- [ ] Try an unavailable app and a malformed address. You get a fallback or refusal, not another app. Check Grid and List on the published test site too.
- [ ] Try a video and a music embed. Check loading, blocked third-party storage and an invalid URL. Ordinary media should not start playing unexpectedly.

## 22 · Real phone and accessibility

Guest · Use Safari on iPhone or Chrome on Android, then repeat the keyboard checks on desktop. Use the same test profile only on that device.

- [ ] Open a small-screen starter, add a link and raise the keyboard. The focused field, confirm button, Add and dismiss controls remain reachable. Check portrait, landscape and browser zoom.
- [ ] Tap between words, select text, paste, use autocorrect and compose an accented or non-Latin word. No duplicate characters, selection jumps or accidental drag.
- [ ] Long-press or lift a sticker, scroll normally, drag a List row and pinch a photo. Each gesture affects only the intended thing. Check dark mode.
- [ ] Toggle Preview between desktop and phone. Return to Edit. It resumes the phone layout and scroll position, not a scaled desktop canvas.
- [ ] On desktop use only Tab, Shift+Tab, Enter, arrows and Escape to add, edit and leave a card. Check focus at 200% zoom, reduced motion and screen-reader labels for icon-only actions.

## 23 · Conflicts and account boundaries

Signed in · Disposable A in two separate browser profiles with independent storage, plus empty test account B. Never try Overwrite on a real site.

- [ ] Open the same published page in both profiles. Edit different cards on that page. Publish from profile 1, then attempt Publish from profile 2. A conflict must stop the second write.
- [ ] In profile 2 choose Reload. Check the other version, then Reapply. Both compatible edits survive. Reload again before publishing: your reapplied changes remain a draft.
- [ ] Repeat with the target deleted elsewhere. Reapply must report skipped edits rather than silently attach them to a different card.
- [ ] If explicitly testing Overwrite, use disposable content only. Confirm the chosen page wins and an unrelated page edited elsewhere is untouched.
- [ ] Open the avatar next to Structure. Verify the signed-in handle, website link and private page-view totals or an unavailable notice. Open Account settings and cancel deletion. No records change.
- [ ] In Site settings → Domains, check the registered addresses. Only on a disposable test domain, change the free address and Undo the draft edit. The registration stays changed. Verify a custom address, publish and return to connect it. The previous address must survive a failed connection.
- [ ] Leave an unsaved draft for A, cancel Sign out once, sign out, switch to B, then back to A. B never sees A’s signed-in draft. A recovers it. A guest draft is never auto-imported into an existing site.

## 24 · Final visitor walkthrough

Signed in · Publish a fictional multi-page site on the test network. Compare a clean signed-out browser with the editor; do not share the URL publicly.

- [ ] Check the home page and one deep link on desktop and phone. Refresh each. Header, address, title, icon, navigation order and Back work without an editor session.
- [ ] Compare Preview with the visitor site for typography, backgrounds, crops, stickers, links, timers and mobile overrides. Check fullscreen originals and at least one uploaded icon.
- [ ] Look for samples, empty cards, editing controls, hidden sections, broken media, horizontal scrolling or stale content. Unlisted links are not private.
- [ ] Make a small edit but don’t publish. Visitors still see the prior version. Publish once and refresh the visitor tab. Confirm only the deliberate change appears.
- [ ] Ask yourself: could I build this without instructions, did anything surprise me, and would I trust it with my own site? Record the three most important fixes, not just visual nits.

## Extra · Repeatable card and migration checks

Optional · One 15-minute slot per group relevant to your site. For each card: add, configure, cancel a replacement, Preview, reload, then remove and Undo. Check a working and unavailable source. Use approved fixtures only.

- [ ] Basics: map, drawing, fluid text, GIF and photo gallery. Check sizing, labels and interaction in both layouts where offered.
- [ ] Media: YouTube, video, Spotify, Apple Music, Bandcamp, SoundCloud, plyr.fm song and playlist, Bluesky media and latest livestream.
- [ ] Activity: ListenBrainz now playing and listens, teal.fm, Rocksky, Popfeed, Status, Bufo status, Friends, latest post, Bluesky post and feed.
- [ ] Other sources: events, upcoming events, RSVPs, GitHub profile and contributors, Semble, My records, RPG character, npmx likes, Margin highlights, RSS and blog posts.
- [ ] Migration, only with a prepared legacy fixture: compare before and after the first publish. Check old pages, unknown cards, replaced media, navigation, deep links and reload. Ask the test operator to verify the original legacy records remain untouched.
