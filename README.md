<div align="center">

<img src="ui/icon.png" width="96" alt="">

# Browser553

**A soft, fast Windows browser that you can change in every way.**

### [⬇ Download for Windows](https://github.com/AssafAlmogDev/browser553/releases/latest)

Unpack `release.zip`, then run `Install.cmd`. No administrator rights needed.

<img src="docs/home.png" width="900" alt="The new tab page in a pink theme">

</div>

## Features

### 🎨 Make it yours
Pick a theme or make your own. Change the tabs, buttons, fonts, shortcuts and night mode.

<img src="docs/themes.png" width="800" alt="The theme gallery">

### 🪟 Two pages, one window
Split the screen with `Ctrl+\`. Pop any video out into its own small window with `Alt+P`.

<img src="docs/split.png" width="800" alt="Two pages side by side">

### 🔒 Private when you want it
Blocks ads and trackers, and disguises your fingerprint. **Really private** turns on all the strict options with one switch.

<img src="docs/privacy.png" width="800" alt="The privacy settings">

### 🍪 A cookie button
See, edit, add or delete the cookies of the site you're on. Keep them, delete them on closing, or never allow them.

<img src="docs/cookies.png" width="800" alt="The cookie panel open over a page">

### 🏷 Find the cheapest price
Compare shops, find coupon codes and sales, and leave out any shop you don't like. The shops in this picture are made up.

<img src="docs/prices.png" width="800" alt="Price comparison with the cheapest offer on top">

### 🧰 Tools built in
Paint, notebook, checklists, calendar, calculator, QR codes, PDF tools and more.

<img src="docs/tools.png" width="800" alt="The tools menu">

### ⌨ Everything from the keyboard
Press `Ctrl+K` and type what you want. Shortcuts work on Hebrew and other keyboard layouts too.

<img src="docs/palette.png" width="800" alt="The command palette">

### And also

| | |
|---|---|
| 📂 **Files** | Drag in PDFs, pictures, video, sound and archives to view, edit, convert or shrink them |
| ⬇ **Downloads** | Asks where to save, and downloads in several parts at once |
| ⬆ **Uploads** | Drop or paste a file when a site asks for one |
| 📖 **Clean reading** | Just the article, with read aloud |
| 🧲 **Torrents** | Opens magnet links and .torrent files |
| 🧅 **Tor windows** | Hide your IP address and open .onion sites |
| 💾 **Backup** | One file, encrypted with your password |
| 📥 **Import** | Bring bookmarks, history, sign-ins and more from other browsers |
| 🤖 **AI apps (MCP)** | Off by default. Watch what the AI does, and take over at any time |

## Install

1. Download `release.zip` from the [latest release](https://github.com/AssafAlmogDev/browser553/releases/latest) and unpack it.
2. Run `Install.cmd`. It adds Start menu and desktop shortcuts.

The app isn't signed, so Windows may warn you the first time.

- **Default browser:** Settings, *This PC and updates*. Windows asks you to confirm.
- **Remove it:** Windows Settings, *Apps*.

## Shortcuts

| Keys | |
|---|---|
| `Ctrl+K` | Command palette |
| `Ctrl+\` | Split screen |
| `Alt+P` | Pop out video |
| `Ctrl+Shift+M` | Sound mixer |
| `Ctrl+Shift+K` | Clock and calendar |
| `Ctrl+M` | Mute this tab |
| Middle click | Open a link in the background |

You can change the shortcuts in Settings.

## Good to know

- **Netflix, Spotify and Disney+** open in Edge, Chrome or Brave, because they need a paid licence.
- **Google** can refuse sign-in from browsers it doesn't know. Sign in with your usual browser, then use Import.
- **Torrents** show your IP address to the people sharing.
- **Privacy protection** makes you harder to follow, not invisible. If being identified would be dangerous, use the official Tor Browser.
- **Converting video** needs ffmpeg on the PC.
- **Coupon codes** come from the web and may be old. Some shops block price checks.

<details>
<summary><b>For developers</b></summary>

Built on Electron and Chromium. You need Node.js and Windows.

| Command | |
|---|---|
| `npm install` | Get everything it needs |
| `npm start` | Run it from source |
| `npm test` | Test it without showing windows |
| `npm run build` | Build the program |
| `npm run release` | Build it and make `release.zip` |
| `scripts\update.cmd` | Get the newest engine with its security fixes |

</details>
