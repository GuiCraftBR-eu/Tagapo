## YT-Chatterino 2.7.0

### Search chat while it’s live

Press **Ctrl+F** with chat focused, or choose **Search messages** in the browser chat menu. Search recent messages by text, emote code, display name, or @login. The counter updates as messages arrive. Use **Enter** and **Shift+Enter** to move between results, then **Esc** to close the search field. Browser search covers the last 250 displayed messages, including replays.

### Keep a separate draft for each channel

Switching destinations in mixed chat now keeps your draft, cursor, and reply with the channel you selected. A delayed send confirmation clears only the message it belongs to. The desktop app also separates sent-message history by destination. Drafts stay in memory for the current chat session.

### Fixes

- Mixed browser chat keeps messages in order when a platform edits or removes a message. Replies and profile history now use the correct channel when two platforms share a message number.
- Browser chat picks up updated link destinations, recognizes more Twitch emotes and multi-part pins, and avoids re-reading every unchanged message on each update.
- Pressing Tab while suggestions are loading now completes the word when the results arrive. Pressing Enter after navigating suggestions selects the highlighted item.
- Desktop search tracks the selected result even when several matches fit on one screen. It respects the setting for hidden deleted messages.
- When a live YouTube watch page omits chat data, the desktop app checks that video’s chat frame before reporting the chat unavailable.
