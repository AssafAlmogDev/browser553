<div align="center">

<img src="ui/icon.png" width="96" alt="">

# Browser553

**A soft, fast Windows browser that you can change in every way.**

Free and open source. No account, no tracking, nothing sent to us.

### [⬇ Download for Windows](https://github.com/AssafAlmogDev/browser553/releases/latest)

Unpack `release.zip`, then run `Install.cmd`. No administrator rights needed.

<img src="docs/home.png" width="900" alt="The new tab page in a pink theme">

</div>

## Features

### ✨ Your own AI, on your PC
Give it a goal and watch it work step by step: use websites, make checklists, notes and files, draw charts, or run commands you allow. It finds Ollama, LM Studio and model files you already have, or recommends and downloads a free model that fits your PC. It asks before it sends, buys or deletes anything.

<img src="docs/ai.png" width="800" alt="The AI working through a plan beside the page it opened">

The website in this picture is made up.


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

### 📄 Edit PDFs
Draw, write, highlight, sign, cover things up, and move or remove pages.

<img src="docs/pdf.png" width="800" alt="Drawing and writing on a PDF">

### 📥 Bring your data
A short introduction shows you around, then helps you move sign-ins, passwords and bookmarks from your other browser. With Brave and Edge the sign-ins come over by themselves.

<img src="docs/intro.png" width="800" alt="The animated introduction">

### 🧰 Tools built in
Paint that tidies your shapes, notebook, checklists, calendar, calculators with graphs, a recorder, QR codes and more.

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
| 🕶 **Private tabs** | One switch on a new tab makes just that tab private |
| 🏷 **Your own addresses** | Type `game` to open a website, a file, or your own program |
| ⚠ **Not secure** | Warns you before pages without encryption |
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
| `Ctrl+Shift+Y` | AI |
| `Alt+A` | AI on top of everything |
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
- **The AI** is only as clever as the model your PC can run. Small models make mistakes, so check important things.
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

## Licence

[MIT](LICENSE). It also uses [work by other people](THIRD-PARTY.md).
