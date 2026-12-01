# Temp Notes for Joplin

Give a note or to-do a self-destruct deadline. When the deadline passes, the plugin moves the note to the trash (default) or deletes it permanently.

Typical uses: one-time passwords, drafts, "today" checklists, anything that should not stay in your notes for long.

## Screenshots

![Deadline dialog](https://raw.githubusercontent.com/agteamdev/joplin-plugin-temp-notes/main/docs/screenshot-dialog.png)

![Permanent deletion warning](https://raw.githubusercontent.com/agteamdev/joplin-plugin-temp-notes/main/docs/screenshot-dialog-warning.png)

![Notes with deadlines](https://raw.githubusercontent.com/agteamdev/joplin-plugin-temp-notes/main/docs/screenshot-list.png)

![Settings](https://raw.githubusercontent.com/agteamdev/joplin-plugin-temp-notes/main/docs/screenshot-settings.png)

## Usage

1. Open or select a note (on desktop you can select several).
2. Click the hourglass button in the note toolbar (the editor toolbar on mobile), or use **Tools → Set self-destruct deadline…**, the note list context menu, or `Ctrl+Alt+Shift+D` (`Cmd+Alt+Shift+D` on macOS).
3. Pick a date and time, or a preset (1 hour, 24 hours, 7 days, end of day, end of week). Tick **Delete permanently** to skip the trash.
4. Open the same command on the note again to change or remove the deadline.

To see everything that is scheduled, use **Tools → Show notes with deadlines** (desktop) or the **All deadlines…** button in the deadline dialog. The list shows the time left and the deletion mode, and lets you edit or remove a deadline.

Notes with a deadline also carry the tag **Temp Notes**. Click it in the sidebar tag list to filter the note list down to those notes. Please do not delete or rename this tag. (Joplin older than 3.5 shows tag names in lower case.)

Other Tools menu commands: show the deletion log, cancel all deadlines in the current notebook.

## Settings

Tools → Options → Temp Notes: check interval, default deletion mode, handling of completed to-dos, one-time confirmation for permanent deletion, protected notebooks, deletion log, and removal of note history on permanent deletion.

Notes in a protected notebook (or its sub-notebooks) cannot get deadlines, and existing deadlines on them are not executed.

## How it works

- The deadline is stored in the note's plugin data, so it survives restarts and sync, and does not depend on the note body.
- Duplicating a note does not copy its deadline: the copy is left without one.
- The plugin makes no network requests.
- The dialogs use Joplin's theme colors and fonts.

## Important limitations

- Deletion only happens while Joplin is running. If it was closed at the deadline, the note is deleted shortly after the next start. On a phone the app is often not running, so a desktop client that stays open is more reliable. The deletion then syncs to the phone.
- Deletion is synced to all your devices. This cannot be undone when permanent mode is used.
- Joplin's note history may keep the old content of a deleted note. Permanent mode tries to delete it, but this is not guaranteed. If privacy matters, also turn off or clear note history in Joplin.
- Copies outside Joplin (backups, third-party tools, sync targets) are not controlled by this plugin.
- The deletion log exists for transparency and debugging. It cannot restore a permanently deleted note.
- The plugin's settings and the deletion log are local to each Joplin profile.
- Mobile: plugin support in Joplin mobile is still limited. There are no menus on mobile, so use the toolbar button.

## Requirements

Joplin 3.0 or newer (desktop and mobile). Older versions have no trash, so the "move to trash" mode could not work.

## Support

[Patreon](https://www.patreon.com/al3xg0r) · [Donate](https://nowpayments.io/donation/al3xg0r)

## License

MIT
