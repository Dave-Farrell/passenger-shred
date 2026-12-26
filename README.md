# Passenger Shred

A five-fret guitar rhythm game for the passenger seat. It runs in the browser, looks like a 1970s road movie, and plays with no signal at all.

## Play it with nothing to install

1. **Put the `site` folder on any host with an https address.** Cloudflare Pages and Netlify let you drag the folder into a web page. For GitHub Pages, push this whole project to a repository and set Settings, Pages, Source to GitHub Actions; after that every push updates the game.
2. **Open that address once on good wifi**, in Safari on the iPad. Wait for the green light: "Road ready: plays with no signal".
3. **Share, then Add to Home Screen**, and open it from that icon from then on.

After that the game never needs a connection. Everything it runs on, including your songs, is on the iPad. Songs you add in Safari and songs you add in the Home Screen app may be kept separately, so add your songs from the icon.

## Songs

- **Four original songs are built in.** They are written as notes and played by a synthesizer, so they add almost nothing to the download.
- **Add songs** takes `.sng` files, `.zip` files, or a `.chart` or `.mid` file selected together with its audio.
- **Make a chart** turns any audio file into a playable song. "Draft it for me" writes a first version by listening to it.
- **Glove box** is where songs are stored. Save one song or all of them as a file, load them on another device, or download songs from a link. Downloads pick up where they stopped after lost signal.

To keep songs on your own site and download them on the road, put `.sng` or `.zip` files in `site/songs`, run `python tools/stock-songs.py`, and upload the folder again. They then show up in the Glove box. Only do this with songs you have the right to share: anyone with the address can fetch them. Git ignores that folder on purpose, so this works on drag-and-drop hosts and not through GitHub Pages.

## Controls

- **Keyboard:** hold F1 to F5 or A S D F G (1 to 5 also work) for the frets and strum with Enter or Space. Shift is star power, Esc pauses. If your F keys change the volume or brightness, use the letters or turn on Fn Lock.
- **Touch:** tap the lanes.
- **Your songs:** sort them A to Z, by artist or by genre, and search once you have more than ten. On a keyboard, the up and down arrows move through the list and Enter plays. If a song has the wrong title, artist or genre, fix it in the Glove box under Details.
- **Bass and drums:** pick Guitar, Bass or Drums above the difficulty. The four original songs have all three, and so do your own songs if their files include them. For drums, F1 to F4 or A S D F hit the pads and Space or Enter is the kick. On a touch screen the kick is the lane on the right.
- **Combos:** long runs without a miss bring out stars, stripes and sunbeams. Keep one going and the game calls you a Key Board Warrior. You can turn this off under Settings, Picture.
- **Guitar:** hold the frets and strum. If yours acts as a keyboard, leave "Strum on a keyboard" on in Settings.

## Lowest lag

- Use the iPad's speaker or wired headphones. Bluetooth adds a delay no game can remove, only correct for.
- Settings, Sound, **Run lag test** once for each way you listen. The game remembers a correction for speaker, wired and Bluetooth.
- Turn off Low Power Mode, which halves the frame rate.

See `CLAUDE.md` for how it works.
