# ∿∿ Tidewire

An open-source AI agent that runs on your own computer. Chat with it in the terminal or from your phone on Telegram, and it actually does things: runs commands, reads and writes files, fetches web pages and remembers what you tell it. It **asks before anything risky**, and every action goes into a log you can read and undo from.

- Runs on **Windows, Linux and macOS** (Node.js 20+), no other dependencies
- Uses **Ollama** for free, private local models, or any **OpenAI-compatible API** (Groq, OpenRouter, OpenAI, LM Studio)
- **Telegram** bot with Allow/Deny buttons for risky actions, private to you via a pairing code
- Long-term **memory** as a plain markdown file you can edit
- **Skills**: teach it something new with a folder and a README

## Install

**Windows** (PowerShell):

```powershell
irm https://raw.githubusercontent.com/NucleanYT/tidewire/main/install.ps1 | iex
```

If you see "running scripts is disabled", that's fine: the installer makes the `tidewire` command work anyway.

**Linux / macOS**:

```sh
curl -fsSL https://raw.githubusercontent.com/NucleanYT/tidewire/main/install.sh | sh
```

**Or with npm directly**, anywhere:

```sh
npm install -g https://codeload.github.com/NucleanYT/tidewire/tar.gz/refs/heads/main
```

Then:

```sh
tidewire onboard   # pick a model, a name, a folder and (optionally) Telegram
tidewire           # start chatting
```

**Free cloud option:** pick OpenRouter during `tidewire onboard` and it lists only the free models (names ending in `:free`), with the ones that can use tools first. You need a free OpenRouter account and key, no card. Free models have a daily request limit, and every step of a task (each command it runs) counts as one request.

For local models, install [Ollama](https://ollama.com/download) and pull one that can use tools:

```sh
ollama pull qwen2.5:7b      # good all-rounder, fits an 8–12 GB GPU
```

## What you can ask

> what's taking up space in my Downloads folder?
> make a folder called roblox-scripts and put a README in it
> fetch https://example.com and summarise it
> remember that I prefer short answers

When it wants to run a command or write a file you see exactly what, and choose allow or deny.

## Commands

| Command | What it does |
| --- | --- |
| `tidewire` | Chat in the terminal (runs setup the first time) |
| `tidewire run "<task>"` | Do one task and exit |
| `tidewire onboard` | Set up the model, name, folder and Telegram |
| `tidewire model [name]` | Switch model (pick from a list, or give a name) |
| `tidewire install-model [size]` | Build Tidewire's own model in Ollama (`/install-tidewire-model` in the chat) |
| `tidewire start` / `stop` / `status` | Run in the background for Telegram |
| `tidewire start --foreground` | Same, but in this terminal |
| `tidewire logs [-f] [-n 20]` | The action log; `-f` follows it live |
| `tidewire undo <id>` | Revert a file write from the log |
| `tidewire memory [show\|edit\|clear]` | Long-term memory |
| `tidewire skills [list\|add <folder>\|remove <name>]` | Manage skills |
| `tidewire config [show\|path\|get\|set]` | Read or change settings |
| `tidewire doctor` | Check that everything works |
| `tidewire check [folder]` | Check a website folder for broken HTML, HTML/CSS mismatches, missing files and JS errors |
| `tidewire update` | Get the latest version |

In the chat: `/help`, `/clear`, `/memory`, `/model`, `/exit`. Ctrl+C stops a reply.

**Switch models mid-conversation** with `/model`: it lists your models (on OpenRouter, only the free ones, tool-capable first) and you pick a number. You can also type part of a name, like `/model qwen`. The conversation carries on with the new model, and the choice is saved for next time. The Telegram bot has `/model` too.

## Automatic website checks

Small and free models make mistakes: a heading closed with the wrong tag, CSS class names that don't match the HTML, a `script.js` that's linked but never written. So whenever the AI writes a website, Tidewire checks the files itself and, if it finds problems, sends them back to the model to fix (up to 2 rounds) before it tells you it's done:

```
  🔎 automatic check found 4 problems, asking the model to fix them (round 1)
    · index.html:6 </p> should probably be </h3> (the <h3> opened on line 6)
    · index.html:3 <link> links to styles.css, which doesn't exist
  ...
  ✓ checked the website: no problems found
```

It checks HTML tags and attributes, duplicate ids, links to sections and files that don't exist, CSS braces, class names the HTML and CSS disagree on, ids and classes the JavaScript looks for, and JavaScript syntax. Run it yourself with `tidewire check my-site`, or turn it off with `tidewire config set checks false`.

**Tool calls written as text.** Some models (small ones, and fine-tunes like the trained Tidewire model) sometimes write a tool call as plain text, for example `<tool_call>{…}</tool_call>`, `<tools>{…}</tools>`, a bare `{"name": …}` or `<xml><name>write_file</name><arguments>…`, instead of using the proper tool-call field. Tidewire spots these and runs them like normal tool calls (only for its own tools, and only when the call is complete), so files still get written instead of being pasted into the chat.

**Made-up work is caught.** If a reply says it created something at a path that doesn't exist and no file was written, Tidewire tells you and asks the model to actually do it. If the model still doesn't, you're told plainly that nothing on your computer changed.

Every model also gets coding rules: use only the facts you give it, follow your design instructions exactly, and keep names consistent across files (`tidewire config set focus general` turns them off).

## The Tidewire model

Tidewire has its own model for Ollama, called `tidewire`, and its **main priority is coding and making websites**. It's built on Qwen 2.5 Coder (an open coding model that can use tools), packaged with Tidewire's personality and settings tuned for agent work, including a much larger context window than Ollama's default.

When Tidewire runs on it, it works like a developer: it writes complete files with no placeholders, builds websites as their own project folder (plain HTML/CSS/JS unless you ask for React or another framework through Vite), checks its code, and offers to open the finished site in your browser.

To install it, type this in the chat:

```
/install-tidewire-model
```

or run `tidewire install-model [small|standard|large]`. It checks your graphics card, recommends a size, downloads the base model with a progress bar, builds `tidewire`, and switches to it. It also works on its own with `ollama run tidewire`. The recipe is in [`model/Modelfile`](model/Modelfile).

| Size | Based on | Download | Good for |
| --- | --- | --- | --- |
| small | qwen2.5-coder:3b | ~1.9 GB | most PCs, fast |
| standard | qwen2.5-coder:7b | ~4.7 GB | 8 GB+ graphics cards |
| large | qwen2.5-coder:14b | ~9 GB | 12 GB+ graphics cards |

Already installed an older `tidewire` model? Run `/install-tidewire-model` again to rebuild it on the coder base.

## Updating

Tidewire updates itself. When you open it and a newer version is on GitHub, it asks **Update now?** Say yes and it installs the update and drops you straight back into the chat. You can also run `tidewire update` any time.

```sh
tidewire config set autoUpdate always   # update without asking
tidewire config set autoUpdate off      # never check
```

## Telegram

1. In Telegram, message **@BotFather**, send `/newbot` and copy the token.
2. Run `tidewire onboard` and paste the token when asked.
3. Run `tidewire start`. It prints a 6-digit code; send it to your bot. From then on the bot only answers you.

The bot asks with **Allow / Deny** buttons before running commands or writing files.

## Permissions

Each tool is `ask`, `allow` or `deny` in the config:

```sh
tidewire config set permissions.run_shell ask      # default
tidewire config set permissions.web_fetch deny
```

| Tool | Default |
| --- | --- |
| `run_shell` (PowerShell on Windows, bash elsewhere) | ask |
| `write_file` (backed up, undoable) | ask |
| `read_file`, `list_dir`, `web_fetch`, `remember`, `read_skill` | allow |

## Files

Everything lives in `~/.tidewire` (`C:\Users\<you>\.tidewire` on Windows):

```
config.json        settings (your API key and bot token are stored here)
memory.md          what it remembers, one fact per line
logs/actions.jsonl every action, one JSON line each
backups/           previous versions of files it wrote, for undo
skills/<name>/     installed skills (a README.md each)
```

## Skills

Tidewire comes with **8 built-in website skills**: ready-made, tested code the AI copies instead of writing its own. Small models are bad at 3D maths and fiddly layouts, so for these it changes only the text, links and colours. Every new site starts from `site-starter`, and the AI picks whichever others fit what you asked for.

| Skill | What it adds |
| --- | --- |
| `site-starter` | Dark base page: colours, fonts, hero, buttons, cards, footer. Every site starts here |
| `split-top-bar` | Top bar as three floating frosted-glass pills (brand, links, actions), highlights the section you're on, phone menu |
| `ascii-3d` | A spinning 3D shape (knot, donut, sphere or cube) drawn in text characters, follows the mouse |
| `voxel-wave` | An animated 3D wave of blocks that ripples where you point |
| `three-js-hero` | A real WebGL 3D crystal with floating particles (three.js), falls back to a glow if three.js can't load |
| `css-3d-cube` | A 3D cube you can drag to spin, with content on each face |
| `tilt-cards` | Cards that tilt in 3D toward the mouse, and fade in as you scroll |
| `typing-terminal` | A terminal that types out commands and output line by line, with a replay button |

Try: *"make a website for my bakery with a split top bar and a 3D donut"*. See them with `tidewire skills`. Each skill folder also has a `demo/` page you can open in a browser.

### Your own skills

A skill is a folder with a `README.md` of instructions, for example:

```
invoice-helper/
  README.md   ← "# Invoice helper — read PDFs in ~/Invoices and total them…"
```

`tidewire skills add ./invoice-helper` installs it. The agent sees each skill's title and reads the full README when it needs it.

## Development

```sh
git clone https://github.com/NucleanYT/tidewire && cd tidewire
npm link        # use your checkout as the global "tidewire"
npm test        # end-to-end tests against a fake model and a fake Telegram
```

MIT licensed.
