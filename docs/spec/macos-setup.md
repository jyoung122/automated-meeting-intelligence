# macOS Setup Guide

Step-by-step environment setup for running DSIP on a MacBook. Written for someone who is comfortable with computers but hasn't done backend development before.

---

## What You're Installing and Why

| Tool | Why You Need It |
|------|----------------|
| Node.js | Runs the pipeline scripts |
| Claude Code | The AI that reads transcripts and generates recommendations |
| Git | Gets the code from GitHub onto your machine |
| Microsoft Outlook | The pipeline sends emails through Outlook (your existing account) |
| Fireflies API key | Lets the pipeline pull your team's meeting transcripts |

---

## Step 1: Check What You Already Have

Open Terminal (search "Terminal" in Spotlight, or find it in Applications → Utilities).

Check Node.js:
```bash
node --version
```

If you see `v18.x.x` or higher, you're good. If you get "command not found" or see v16 or lower, go to Step 2.

Check Git:
```bash
git --version
```

If you see any version number, Git is installed. Macs come with Git.

---

## Step 2: Install Node.js (if needed)

The easiest way is with Homebrew (macOS package manager).

**Install Homebrew first** (if you don't have it):
```bash
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
```

Follow the prompts. It will ask for your Mac password. This is safe — Homebrew is standard developer tooling.

**Then install Node:**
```bash
brew install node
```

**Verify it worked:**
```bash
node --version   # should show v20.x.x or similar
npm --version    # should show a version number
```

---

## Step 3: Install Claude Code

Claude Code is the AI command-line tool that runs the pipeline.

```bash
npm install -g @anthropic-ai/claude-code
```

**Verify:**
```bash
claude --version
```

**Sign in** (you need an Anthropic account with Claude Code access):
```bash
claude login
```

This opens a browser window where you sign in. After that, Claude Code is authenticated on your machine.

> Note: If `claude login` doesn't work, visit claude.ai/code and follow the CLI setup instructions there.

---

## Step 4: Clone the Repository

```bash
cd ~                          # go to your home folder
mkdir projects && cd projects # create a projects folder (optional but tidy)
git clone https://github.com/jyoung122/automated-meeting-intelligence.git
cd automated-meeting-intelligence
```

You should now see the project files when you run `ls`.

---

## Step 5: Set Up Your Config File

The pipeline needs to know who's in your pods and what their Fireflies keys are.

```bash
cp config/dsip-config.example.json config/dsip-config.json
```

Now open the config file in a text editor. If you have VS Code:
```bash
code config/dsip-config.json
```

Or just open it in TextEdit:
```bash
open -a TextEdit config/dsip-config.json
```

**Fill in these values:**

1. `pods[].pod_name` — The name of each pod (e.g., "Pod Alpha")
2. `pods[].lead_email` — The pod lead's email address (they'll receive the Monday digest)
3. `pods[].members[].name` — Each rep's name
4. `pods[].members[].email` — Each rep's work email
5. `pods[].members[].fireflies_api_key` — Each rep's Fireflies key (see Step 6)
6. `system.manager_email` — Your manager's email for the weekly rollup

> **Important:** `config/dsip-config.json` is gitignored. It contains API keys and should never be committed. It stays on your machine only.

---

## Step 6: Get Fireflies API Keys

Every sales rep whose meetings you want to track needs to give you their Fireflies API key. Here's how they get it:

**Instructions for each rep (forward this to them):**

> 1. Log into [app.fireflies.ai](https://app.fireflies.ai)
> 2. Click your profile icon (top right)
> 3. Go to **Integrations**
> 4. Find the **Developer** section
> 5. Copy the API key
> 6. Send it to Jared

Once you have each key, add it to the corresponding `fireflies_api_key` field in `config/dsip-config.json`.

**Test each key works:**
```bash
node skills/fireflies-client/scripts/validate-key.js --key "PASTE_KEY_HERE"
```

If it works, you'll see the rep's name and email printed. If it fails with "authentication_error", the key is wrong or the rep needs to regenerate it.

---

## Step 7: Make Sure Outlook Is Running

The pipeline sends emails through the Outlook application on your Mac. It does NOT use SMTP or a separate email service — it controls the Outlook app directly.

Requirements:
- Microsoft Outlook for Mac is installed (part of Microsoft 365)
- You're signed into Outlook with the account you want to send FROM
- Outlook is running (or at least installed — the pipeline will try to open it)

> **What email address do the digests come from?** Whatever account is signed into Outlook on your machine. This should ideally be a team or service account (e.g., `operations@diamanti.com`), not your personal email. Talk to your IT team if you need a new account.

**Test that Outlook sending works:**
```bash
node skills/outlook-email/scripts/send-email.js \
  --to "your-own-email@diamanti.com" \
  --subject "DSIP email test" \
  --body "If you got this, email sending works."
```

Check that the email arrives. If Outlook pops up with a permission dialog, click Allow.

---

## Step 8: Do a Dry Run

Before anything sends real emails or writes real state, do a dry run:

```bash
npm run dsip:test
```

This runs the entire pipeline — ingests from Fireflies, extracts, tracks, generates recommendations, formats digests — but sends no emails and writes nothing to the ledger.

You'll see the output in the terminal. Check that:
- Pod names are correct
- Rep names are correct
- No `[ERROR]` lines (warnings are OK)
- The digest format looks right

---

## Step 9: First Live Run

Run the ingest step first to pull in recent meetings:

```bash
npm run dsip:ingest
```

You'll see which meetings were found. Then ask Claude Code to extract them:

```bash
claude "Read skills/dsip-pipeline/SKILL.md and extract all pending_extract meetings"
```

Claude will pull each transcript from Fireflies, extract the structured data, and save it to the ledger. Watch the output.

When extraction is done, run track and digest:
```bash
npm run dsip:track
npm run dsip:digest
```

Check your inbox (and the pod lead inboxes) for the digest emails.

---

## Troubleshooting Common Issues

**"command not found: node"**
Node isn't installed or isn't on your PATH. Re-run Step 2. After installing, close and reopen your Terminal.

**"command not found: claude"**
Claude Code isn't installed or isn't on your PATH. Re-run Step 3. Try `npm install -g @anthropic-ai/claude-code` again.

**Fireflies key validation fails ("authentication_error")**
The key is wrong or expired. Ask the rep to log into Fireflies and re-copy the key from Settings → Integrations → Developer.

**No meetings showing up in ingest**
- Check the `since` date — by default it looks back 24 hours. If running for the first time, run: `node skills/dsip-pipeline/scripts/run-pipeline.js --phase ingest` and check the output.
- Check `skip_internal_only` in your config — if all meetings have only Diamanti attendees, they'll be skipped.
- Verify meetings are actually in Fireflies (log into app.fireflies.ai and check).

**Email send fails**
- Is Outlook open? Open it manually and try again.
- Is the Mac asleep or screensaver active? The pipeline needs the OS awake.
- Try the test: `node skills/outlook-email/scripts/send-email.js --to "your@email.com" --subject "test" --body "hi"`
- If Outlook asks for permission ("Allow Automation"), click Allow and try again.

**`config/dsip-config.json` not found**
You forgot Step 5. Run `cp config/dsip-config.example.json config/dsip-config.json` and fill it in.

---

## Keeping the System Running

The pipeline runs best when:
1. Your MacBook is on and not sleeping during business hours
2. Outlook is open (or will be opened by the pipeline)
3. You have a good WiFi connection

**To prevent sleep:** System Settings → Battery → uncheck "Enable Power Nap" and set "Turn display off after" to something longer than your polling interval.

For a more reliable setup, consider running on an always-on Mac Mini or plugged-in MacBook. The whole thing runs in a Terminal session — no special server setup needed.
