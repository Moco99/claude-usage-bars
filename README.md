# claude-usage-bars

A Claude Code plugin that shows usage and context progress bars in the status line.

```
▶▶ accept edits on (shift+tab to cycle)    usg ████████░░ 79%·3h  ctx █████░░░░░ 48%
```

## Installation

Run these two commands in Claude Code:

```
/plugin marketplace add Moco99/claude-usage-bars
```
```
/plugin install claude-usage-bars@moco99
```

Then restart Claude Code: the first run configures `~/.claude/settings.json`, and the bars appear from the next session on.

Bars need a Claude Pro/Max subscription; with an API key the `usg` bar stays at 0%.

## Bars

| Bar | Color | Data source |
|-----|-------|-------------|
| `usg` | `#B3B9F4` (lavender) | Rate limit usage — resets every 5h |
| `ctx` | `#CA7C5E` (orange) | Context window tokens used |

The `·Xh` next to the usage bar shows hours until your rate limit resets.

## Multiple terminals

All open sessions share the latest usage reading through `~/.claude/claude-usage-bars-state.json`, so tabs stay in sync and a new tab shows your current usage instead of 0%. Within the same 5h window the highest reading wins (usage only goes up); `--` is shown until the first reading exists.

## Updating

```
/plugin marketplace update moco99
/plugin update claude-usage-bars@moco99
```

Then restart Claude Code.

## Customize colors

```
/bar-colors --usage #FF6B6B --ctx #4ECDC4
```

Both flags are optional — you can change one or both at a time. Colors must be in `#RRGGBB` format.

## How it works

- A `statusline` script reads JSON from Claude Code's native status line mechanism (stdin) and renders colored Unicode bars via ANSI escape codes
- A `SessionStart` hook auto-configures `~/.claude/settings.json` on first run (idempotent)
- User colors are stored in `~/.claude/claude-usage-bars.json`
- No npm dependencies — pure Node.js

## Uninstall

```
/plugin uninstall claude-usage-bars
```

This removes the plugin. The `statusline` entry in `~/.claude/settings.json` will need to be removed manually (or it will silently fail to find the script).


hope yall like it!!!
