<p align="right">
  <a href="GOOGLE-LOGIN.md"><img src="readme/portugues.svg" width="194" height="34" alt="Ler em português"></a>
</p>

# Google sign-in error 403 (`access_denied`)

If Google says the app is in testing and only approved testers can access it, the Google account you selected isn’t on the OAuth project’s test user list. The project owner manages this list in Google Cloud. Reinstalling YT-Chatterino won’t change who can sign in.

## Add a test user

If you manage the Google Cloud project, follow these steps.

1. Open the [Google Cloud console](https://console.cloud.google.com/) and select **the project that issued the OAuth JSON file you chose in YT-Chatterino**.
2. Go to **Google Auth Platform → Audience**. In older versions of the console, look under **APIs & Services → OAuth consent screen**.
3. To test with personal Google accounts outside your organization, set the audience to **External**. Under **Test users**, click **Add users** and enter the exact email address of the Google account the tester will use in the browser.
4. Save your changes. In YT-Chatterino, open **Settings → Accounts**, cancel the pending sign-in, and try again with the account you just added.

Repository collaborators and Google Cloud project editors still need to be listed under **Test users**. YT-Chatterino keeps using the project linked to your JSON file even if you switch projects in the console.

## Use your own Google Cloud project

If someone else manages the project, ask them to add your account as a test user. You can also set up your own project.

1. Create a Google Cloud project and enable **YouTube Data API v3**.
2. Set up **Google Auth Platform** and add your account as a test user.
3. Create an OAuth client of type **Desktop app** and download its JSON file.
4. In YT-Chatterino, open **Settings → Accounts** and select **Choose Google OAuth JSON…**. If you’ve already selected a file, use **Change Google OAuth JSON…**. Select the file you downloaded and sign in again.

Keep tokens, saved profiles, and private credential files to yourself. You can use your own credentials without changing the app’s code or uploading your JSON file to this repository.

## Public distribution and other sign-in issues

The test user list is for testing. To distribute a shared OAuth client publicly, the project owner must meet Google’s publishing and verification requirements for the requested scopes. Switching the project to production doesn’t guarantee approval or remove verification requirements.

You may also see `access_denied` if you decline a permission request or your organization restricts access. If the browser shows a different message, check the details and contact your account administrator if needed. YT-Chatterino can’t override those restrictions.

External projects in testing may require you to sign in again after seven days. **You can still read public YouTube chats without signing in.** Sending messages and moderating require a signed-in account with the appropriate channel permissions.
