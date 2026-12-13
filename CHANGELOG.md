# Changelog

## Unreleased

- **Mobile:** a cleaner layout on small screens: equal-width, finger-sized buttons in two columns, date and time stack when there is no room, and the list height follows the screen height.

## 0.2.1

- **Fixed (mobile):** the buttons of the deadline list and of the deadline dialog no longer run off the screen. On a phone the list now has an action selector (Edit, +1 hour, +1 day, Remove deadline) inside the dialog, and the deadline dialog has three buttons.

## 0.2.0

- **Fixed:** a note with a permanent deadline was moved to the trash instead of being deleted. The result is now checked, and the log records what really happened.
- The index tag is now called **🕒 Temp Notes**. Older tags are renamed automatically and keep their notes.
- Wait for a recent sync before deleting (setting, default 30 minutes), so a device with outdated data cannot delete a note whose deadline was changed elsewhere.
- Ask before deleting a large batch of notes at once (setting, default more than 5).
- The deletion log no longer stores titles of permanently deleted notes by default; new setting for it; the log can be cleared.
- Automatic deadline for a notebook chosen in the settings (hours and deletion mode are settings too). Existing notes are scheduled only after confirmation.
- List of deadlines: **+1 hour** and **+1 day** buttons.
- Optional 🕒 mark in the title of notes with a deadline.

## 0.1.0

- Initial version: self-destruct deadlines for notes and to-dos.
- Two deletion modes: move to trash (default) or delete permanently.
- Deadline dialog with quick presets, bulk setting, and per-note permanent mode. The dialogs follow the Joplin theme.
- Toolbar button above the note (note toolbar on desktop, editor toolbar on mobile).
- List of notes with deadlines (edit or remove from the list); the **Temp Notes** tag filters them in the sidebar.
- A duplicated note does not inherit the deadline of the original.
- Protected notebooks, completed to-do handling, deletion log.
- Desktop and mobile. UI languages: English, Ukrainian, Russian.
