# Browser553

A soft, fast browser for Windows that you can change in every way. Built on Electron and Chromium.

## Install
1. Download `release.zip` from the Releases page and unpack it.
2. Run `Install.cmd`. It needs no administrator rights and adds Start menu and desktop shortcuts.

The app isn't signed, so Windows may warn you the first time. To remove it, use Windows Settings, Apps.
To make it your default browser: Settings, This PC and updates. Windows asks you to confirm.

## What is in it
- **Privacy:** ad and tracker blocking, fingerprint disguise, Tor windows, history on or off, and a **cookie button** in the address box to edit, add, delete or block a site's cookies. **Really private** in the menu turns all of it on at once.
- **Browsing:** split screen, command palette, sleeping tabs, pop-out video, sound mixer, site nicknames, themes, night mode.
- **Files:** drag in PDFs, pictures, video, sound, text and archives to view, edit, convert or shrink them. Right-click anything to save it as another format.
- **Downloads and uploads:** asks where to save, resumes, and shows a drop-and-paste window when a site wants a file.
- **Prices:** compare shops, find coupon codes and sales, keep to Israeli or Hebrew shops, get told when a price drops.
- **Tools:** paint, notebook, lists, calendar with reminders, clean reading with read aloud, computer stats and more.
- **Backup:** one file, encrypted with your password.
- **AI apps (MCP):** off by default. Settings, AI (MCP) has the text to give your AI. You see what it does, can take over, and it asks before risky clicks.

## Keys
They work on any keyboard layout, Hebrew too, and can be changed in Settings.

| Keys | |
|---|---|
| Ctrl+K | Command palette |
| Ctrl+\ | Split screen |
| Alt+P | Pop out video |
| Ctrl+Shift+M | Sound mixer |
| Ctrl+Shift+K | Clock and calendar |
| Ctrl+M | Mute this tab |
| Middle click | Open a link or a copy of the page in the background |

## Limits worth knowing
- **Netflix, Spotify, Disney+ and similar** need a paid licence for protected media, so they open in Edge, Chrome or Brave.
- **Google** can refuse sign-in from browsers it doesn't know. Sign in with your usual browser, then use Import.
- **Torrents** show your IP address to the people sharing. They are off while your IP is hidden.
- **Privacy protection** makes you much harder to follow, not invisible. If being identified would be dangerous, use the official Tor Browser.
- **Converting video** needs ffmpeg on the PC.
- **Coupon codes** come from the web and may be old. Some shops block price checks.

## Changing it
`npm install`, then `npm start` runs it, `npm test` tests it without showing windows, `npm run build` builds it and `npm run release` makes `release.zip`. `scripts\update.cmd` fetches the newest engine with its security fixes.
