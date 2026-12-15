# Joplin Plugin - Temp Notes

Give any note or to-do a **self-destruct deadline**. When the time comes, the plugin moves the note to the trash or deletes it permanently, as you choose for each note.

Made for things that should not stay in your notes for long: one-time passwords and tokens, drafts, shopping lists, "today" checklists.

**Note**: Requires Joplin 3.0 or newer (the trash was introduced in Joplin 3.0).

![Deadline dialog](https://raw.githubusercontent.com/agteamdev/joplin-plugin-temp-notes/main/docs/screenshot-dialog.png)

## Features

- Set a deadline (date and time, to the minute) on notes and to-dos, one at a time or on a whole selection.
- Quick presets: in 1 hour, in 24 hours, in 7 days, end of day, end of week.
- Two deletion modes, chosen per note: **move to trash** (default, can be restored) or **delete permanently**.
- A list of all notes with a deadline, with the time left, where you can edit, extend (+1 hour, +1 day) or remove deadlines.
- **Automatic deadline for a notebook**: pick a notebook in the settings, and every new note in it gets a deadline by itself.
- Optional 🕒 mark in the title of notes that have a deadline.
- Safety nets: a warning for deadlines shorter than 60 minutes, a one-time confirmation before the first permanent deadline, protected notebooks, a choice for completed to-dos, a wait for a recent sync before deleting, and a question before a large batch is deleted.
- A deletion log for transparency, with control over whether note titles are stored. Notes that were moved to the trash can be **restored from the log**.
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

- Download the plugin file, `joplin-plugin-temp-notes-<version>.jpl` (take the newest version), from the [releases page](https://github.com/agteamdev/joplin-plugin-temp-notes/releases)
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

- `Tools > Show notes with deadlines`, or the **All deadlines...** button in the deadline dialog, opens the list with the time left and the deletion mode. Select a row, then **Edit**, **+1 hour**, **+1 day** or **Remove deadline**. Extending counts from the current deadline, or from now if it has already passed.
- Notes with a deadline also carry the tag **🕒 Temp Notes**. Click it in the sidebar to filter the note list down to those notes. Please do not delete or rename this tag. (Joplin older than 3.5 shows tag names in lower case.)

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

### Automatic deadline for a notebook

In the settings, choose a notebook under **Automatic deadline for a notebook**, and set the number of hours and the deletion mode. Notes created in that notebook, or moved into it (sub-notebooks included), get a deadline by themselves.

- When you choose the notebook, the plugin asks whether the notes that are already in it should be scheduled too. **Existing notes are never scheduled without your answer.**
- A note is handled only once. If you remove its deadline, it will not get one again.
- A note that already has a deadline keeps it. Protected notebooks are skipped.
- **If you move a note out of that notebook, its automatic deadline is removed.** A deadline you set yourself stays, and moving the note back in schedules it again. Deadlines created by versions before this behaviour was added do not remember where they came from, so remove those by hand if needed.
- Choosing automatic **permanent** deletion asks for the same one-time confirmation as the dialog does.
- The notebook list is read when Joplin starts, so restart Joplin after creating a new notebook.

### Title mark

Turn on **Mark notes with a deadline in the title** to see 🕒 before the title of every note with a deadline. This really changes the note title: it syncs to your other devices, and it affects sorting by title. The mark is removed when the deadline is removed or executed, and when you turn the setting off. If you plan to uninstall the plugin, turn the setting off first.

### Safety checks

- **Wait for a recent sync.** When synchronisation is set up, notes are deleted only if a sync finished successfully within the last 30 minutes (adjustable, 0 turns it off). This stops a device with outdated data from deleting a note whose deadline you extended on another device. Expired notes wait, and the list tells you so.
- **Do not delete what you are working on.** A note that was edited in the last 5 minutes (adjustable, 0 turns it off) is skipped and deleted on a later check, once it has been left alone.
- **Ask before a large batch.** If more than 5 notes are due at once (adjustable, 0 turns it off), for example after a long break or with a wrong system clock, the plugin lists them and asks before deleting. If you decline, it asks again in an hour.

### Other commands

- `Tools > Show Temp Notes deletion log`: lists what the plugin deleted. Entries moved to the trash that are still there are marked **in trash**: select one and press **Restore**. You can also clear the log there.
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
| Wait for a recent sync before deleting (minutes) | 30 | See Safety checks. 0 turns it off. Ignored when sync is not set up. |
| Ask before deleting more than this many notes at once | 5 | See Safety checks. 0 turns it off. |
| Don't delete a note edited in the last (minutes) | 5 | See Safety checks. 0 turns it off. |
| Automatic deadline for a notebook | Off | Notebook whose new notes get a deadline automatically. |
| Automatic deadline: hours after the note appears | 24 | Time until the automatic deadline. |
| Automatic deadline: deletion mode | Move to trash | Mode used for automatic deadlines. |
| Mark notes with a deadline in the title | Off | Puts 🕒 before the title. |
| Also delete note history on permanent deletion | On | Tries to remove saved versions of the note before deleting it. |
| Keep a deletion log | On | Records every deletion made by the plugin. |
| Note titles in the deletion log | Only for notes moved to the trash | Titles of permanently deleted notes are not stored by default, so the log does not keep what you wanted gone. |
| Deletion log size (entries) | 200 | The oldest entries are dropped when the limit is reached. |

## How it works

- A note is deleted when the current time is later than its deadline. The check runs at the chosen interval, shortly after Joplin starts, and after each sync.
- The deadline is saved in the note's plugin data and syncs with the note. The plugin remembers which note a deadline belongs to, so a copy of a note does not inherit it.
- Deletions made by the plugin sync to your other devices like any other deletion.
- Plugin settings and the deletion log are local to each Joplin profile.
- Joplin can empty its trash after a number of days (a Joplin setting), so "move to trash" is a safety net only for that long.

## Important limitations

- **Deletion only happens while Joplin is running.** If Joplin was closed at the deadline, the note is deleted shortly after the next start. On a phone the app is often not running, so a desktop client that stays open is more reliable. The deletion then syncs to the phone.
- **Deletion syncs to all your devices.** With permanent deletion this cannot be undone.
- **Note history.** Joplin's note history may keep the old content of a deleted note. Permanent mode tries to delete it, but this is not guaranteed. If privacy matters, also turn off or clear note history in Joplin.
- **Copies outside Joplin** (backups, third-party tools, sync targets) are not controlled by this plugin.
- **Attachments.** Deleting a note does not necessarily remove its attachments at the same moment. If attachments are sensitive, check how your Joplin cleans up unused attachments.
- **The deletion log cannot bring back permanently deleted notes.** Restoring works only for notes that were moved to the trash and are still there. If Joplin has emptied its trash, the entry cannot be restored.
- The deadline relies on the clock of the device that runs Joplin. A wrong system time can delete notes too early or too late.

## Mobile

The plugin works on Joplin mobile (3.0 or newer). There are no menus on mobile: use the clock button in the editor toolbar to set a deadline, and the **All deadlines...** button in the dialog to see the list. The **Log...** button in the list opens the deletion log, where you can restore notes from the trash.

Phones have room for only a few dialog buttons, so on mobile the list works a little differently: select a note, choose an action (**Edit**, **+1 hour**, **+1 day** or **Remove deadline**) inside the dialog, and press OK. To remove a deadline on a phone, use this list. Everything else, including the settings, works as on desktop.

## Development

```bash
npm install
npm run dist        # builds publish/joplin-plugin-temp-notes.jpl
npm run typecheck
npm test
```

`npm run dist` also writes a copy with the plugin version in its name, `release/joplin-plugin-temp-notes-<version>.jpl`, which is the file attached to GitHub releases. See [CONTRIBUTING.md](CONTRIBUTING.md) for tests, translations and the release steps. To try the plugin in Joplin, use `Tools > Options > Plugins > Install from file`, or load the project folder in [development mode](https://joplinapp.org/help/api/references/development_mode).

## Notes

- **There might be bugs.** Please report them in the [issues of this repository](https://github.com/agteamdev/joplin-plugin-temp-notes/issues).
- Changes between versions are listed in the [changelog](CHANGELOG.md).

## Support

[Patreon](https://www.patreon.com/al3xg0r) | [Donate](https://nowpayments.io/donation/al3xg0r)

## License

MIT
