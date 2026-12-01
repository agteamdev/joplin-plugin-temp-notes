# Joplin Plugin - Temp Notes

Give any note or to-do a **self-destruct deadline**. When the time comes, the plugin moves the note to the trash or deletes it permanently, as you choose for each note.

Made for things that should not stay in your notes for long: one-time passwords and tokens, drafts, shopping lists, "today" checklists.

**Note**: Requires Joplin 3.0 or newer (the trash was introduced in Joplin 3.0).

![Deadline dialog](https://raw.githubusercontent.com/agteamdev/joplin-plugin-temp-notes/main/docs/screenshot-dialog.png)

## Features

- Set a deadline (date and time, to the minute) on notes and to-dos, one at a time or on a whole selection.
- Quick presets: in 1 hour, in 24 hours, in 7 days, end of day, end of week.
- Two deletion modes, chosen per note: **move to trash** (default, can be restored) or **delete permanently**.
- A list of all notes with a deadline, with the time left, where you can edit or remove deadlines.
- Safety nets: a warning for deadlines shorter than 60 minutes, a one-time confirmation before the first permanent deadline, protected notebooks, and a choice for completed to-dos.
- A deletion log for transparency.
- Deadlines are stored in the note's plugin data, so they survive restarts and sync, and do not live in the note text.
- Interface in English, Ukrainian and Russian, following the Joplin language. Dialogs follow the Joplin light and dark themes.
- Fully local: the plugin makes no network requests.

## Screenshots

![Permanent deletion warning](https://raw.githubusercontent.com/agteamdev/joplin-plugin-temp-notes/main/docs/screenshot-dialog-warning.png)

![Notes with deadlines](https://raw.githubusercontent.com/agteamdev/joplin-plugin-temp-notes/main/docs/screenshot-list.png)

![Settings](https://raw.githubusercontent.com/agteamdev/joplin-plugin-temp-notes/main/docs/screenshot-settings.png)

## Installation

### Via Joplin Plugin Directory

1. Open Joplin, then `Tools > Options > Plugins`
2. Search for `"Temp Notes"`
3. Click Install
4. Restart Joplin

### Manual Installation

- Download `joplin-plugin-temp-notes.jpl` from the [releases page](https://github.com/agteamdev/joplin-plugin-temp-notes/releases)
- In Joplin open `Tools > Options > Plugins > Install from file` and select the file
- Restart Joplin

### Uninstall

- Open Joplin and navigate to `Tools > Options > Plugins`
- Find `Temp Notes`, press `Delete` to remove it or `Disable` to turn it off
- Restart Joplin

## Usage

### Set a deadline

1. Open a note or to-do (on desktop you can select several).
2. Click the clock button in the note toolbar, or use one of:
   - `Tools > Set self-destruct deadline...`
   - the context menu of the note list
   - the shortcut `Ctrl+Alt+Shift+D` (`Cmd+Alt+Shift+D` on macOS)
3. Pick a date and time, or press a preset. The deadline must be in the future.
4. Tick **Delete permanently (skip trash)** if the note should not go to the trash. A red warning appears, because this cannot be undone.
5. Press OK.

If the deadline is less than 60 minutes away, the plugin asks you to confirm.

### See what is scheduled

- `Tools > Show notes with deadlines`, or the **All deadlines...** button in the deadline dialog, opens the list with the time left and the deletion mode. Select a row, then **Edit** or **Remove deadline**.
- Notes with a deadline also carry the tag **Temp Notes**. Click it in the sidebar to filter the note list down to those notes. Please do not delete or rename this tag. (Joplin older than 3.5 shows tag names in lower case.)

### Change or remove a deadline

Open the same command on the note again: the fields are filled in, and a **Remove deadline** button appears. Duplicating a note does not copy its deadline.

### Deletion modes

| Mode | What happens | Can be undone |
| --- | --- | --- |
| Move to trash (default) | The note goes to the Joplin trash, exactly like deleting it by hand. | Yes, until the trash is emptied |
| Delete permanently | The note is removed without going to the trash. | No |

A note restored from the trash does not get deleted again: its deadline is cleared when the plugin deletes it.

### Protected notebooks

Add notebook titles to **Protected notebooks** in the settings. Notes in them (and in their sub-notebooks) cannot get deadlines, and deadlines that already exist on them are never executed.

### Other commands

- `Tools > Show Temp Notes deletion log`
- `Tools > Cancel all deadlines in the current notebook`

## Settings

`Tools > Options > Temp Notes`

| Setting | Default | Description |
| --- | --- | --- |
| Check interval (minutes) | 2 | How often the plugin looks for notes whose deadline has passed. |
| Default deletion mode | Move to trash | Used for new deadlines. Can be changed per note in the dialog. |
| Completed to-dos at the deadline | Delete them | Delete completed to-dos at the deadline, or skip them. |
| Confirm before first use of permanent deletion | On | Shows a one-time confirmation the first time a permanent deadline is set. |
| Protected notebooks | empty | Notebook titles separated by commas or new lines. |
| Also delete note history on permanent deletion | On | Tries to remove saved versions of the note before deleting it. |
| Keep a deletion log | On | Records every deletion made by the plugin. |
| Deletion log size (entries) | 200 | The oldest entries are dropped when the limit is reached. |

## How it works

- A note is deleted when the current time is later than its deadline. The check runs at the chosen interval, shortly after Joplin starts, and after each sync.
- The deadline is saved in the note's plugin data and syncs with the note. The plugin remembers which note a deadline belongs to, so a copy of a note does not inherit it.
- Deletions made by the plugin sync to your other devices like any other deletion.
- Plugin settings and the deletion log are local to each Joplin profile.

## Important limitations

- **Deletion only happens while Joplin is running.** If Joplin was closed at the deadline, the note is deleted shortly after the next start. On a phone the app is often not running, so a desktop client that stays open is more reliable. The deletion then syncs to the phone.
- **Deletion syncs to all your devices.** With permanent deletion this cannot be undone.
- **Note history.** Joplin's note history may keep the old content of a deleted note. Permanent mode tries to delete it, but this is not guaranteed. If privacy matters, also turn off or clear note history in Joplin.
- **Copies outside Joplin** (backups, third-party tools, sync targets) are not controlled by this plugin.
- **The deletion log cannot restore notes.** It exists for transparency and debugging only. A permanently deleted note cannot be brought back from it.
- The deadline relies on the clock of the device that runs Joplin. A wrong system time can delete notes too early or too late.

## Mobile

The plugin declares mobile support (Joplin mobile 3.0 or newer), but it has not been tested on a phone yet, and plugin support in Joplin mobile is still limited. There are no menus on mobile: use the button in the editor toolbar, and the **All deadlines...** button in the dialog to see the list.

## Development

```bash
npm install
npm run dist
```

This builds the plugin into `publish/joplin-plugin-temp-notes.jpl`. To try it in Joplin, use `Tools > Options > Plugins > Install from file`, or load the project folder in [development mode](https://joplinapp.org/help/api/references/development_mode).

## Notes

- **There might be bugs.** Please report them in the [issues of this repository](https://github.com/agteamdev/joplin-plugin-temp-notes/issues).
- Changes between versions are listed in the [changelog](CHANGELOG.md).

## Support

[Patreon](https://www.patreon.com/al3xg0r) | [Donate](https://nowpayments.io/donation/al3xg0r)

## License

MIT
