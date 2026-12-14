## YT-Chatterino 2.7.1

### Find a link, a viewer, or an alert

Press **Ctrl+F** in the desktop app or the browser extension and open the funnel beside the search field. Combine filters with a phrase to narrow down busy chats.

- `from:ana on:twitch has:link` finds links posted by Ana on Twitch.
- `on:youtube is:alert member` finds YouTube alerts that mention members.
- `on:kick` shows only Kick messages in a mixed chat.

Use **Enter** and **Shift+Enter** to move between results. The extension searches the last 250 displayed messages, including replays.

### Get back to your draft

The browser extension now keeps a separate sent-message history for each channel. Press **Up** to recall a message and **Down** to return to your draft. When emote suggestions are visible, the arrows navigate those suggestions first. History stays in memory for the current chat session.

### Fixes

- Mixed chats keep space for messages and the composer even when a creator has many live streams. Scroll the titles and activity panels to see the rest.
- Dark usernames from light website themes stay readable against the browser chat background.
- Browser replies check that the original message and author still match the website. If the site reuses the row, your text stays in the composer.
- Existing browser messages regain reply controls when the website makes its chat input available again.
- The browser extension checks the active website editor before inserting text and keeps the draft if it cannot confirm the send.
- Switching desktop channels while browsing sent messages now preserves the original draft, cursor and text selection.

The signed Firefox add-on for this release is version **2.7.1.1**. The desktop app and OBS dock are version **2.7.1**.
