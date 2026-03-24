# Thoughts

A personal journaling app for macOS. AirDrop photos of your handwritten journal pages from your iPhone — Thoughts uses Claude AI to transcribe the handwriting, extract mood and subject, and store everything as plain Markdown files on your Mac.

![Thoughts App](resources/screenshot.png)

## Features

- **Handwriting OCR** — photograph your journal pages and let Claude transcribe them
- **Multi-page entries** — select multiple photos at once; they're combined into a single entry in order
- **Manual entries** — type entries directly in the app
- **Search** — full-text search with keyword highlighting
- **Edit history** — all edits are versioned; view previous drafts anytime
- **Insights** — Claude-generated narrative analysis of your journaling patterns
- **Charts** — track emotional wellbeing, word count, mood frequency, and entry effectiveness over time
- **Effectiveness scoring** — Claude rates how introspective each entry is (are you just venting, or actually reaching insights?)
- **Chat** — talk to a therapist persona that has read all your journal entries
- **Analyze** — select any passage, right-click → Analyze for instant therapist commentary; continue the conversation in Chat
- **Menu bar** — lives in your menu bar; always one click away

## Requirements

- macOS (Apple Silicon — M1/M2/M3/M4)
- Your own [Anthropic API key](https://console.anthropic.com) (Claude API — pay-as-you-go, very cheap for personal use)

## Installation

### Option A — Download the app (easiest)

1. Download `Thoughts.app.zip` from the [latest release](../../releases/latest)
2. Unzip and move `Thoughts.app` to your `/Applications` folder
3. Because the app isn't notarized, macOS will block it the first time. Run this once in Terminal:
   ```
   xattr -cr /Applications/Thoughts.app
   ```
4. Open the app, go to **Settings (⚙)**, and enter your Anthropic API key

### Option B — Build from source

```bash
git clone https://github.com/crhv63/thoughts.git
cd thoughts
npm install
npm run dist
# App will be at dist/mac-arm64/Thoughts.app
```

## Where your data lives

All journal entries are stored as plain Markdown files at:
```
~/thoughts/entries/
```

You own your data. No cloud, no accounts, no subscriptions beyond your own Anthropic API key.

## API key setup

1. Go to [console.anthropic.com](https://console.anthropic.com)
2. Create an account and add a small amount of credits ($5 lasts a long time for personal use)
3. Generate an API key under **API Keys**
4. Paste it into Thoughts → Settings

## Intel Mac support

The current release targets Apple Silicon (arm64). To build for Intel, change `arch` in `package.json`:
```json
"mac": {
  "target": [{ "target": "dir", "arch": ["x64"] }]
}
```
Then run `npm run dist`.

## License

MIT
