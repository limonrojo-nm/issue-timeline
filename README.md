<img src="docs/images/logo.png" alt="" width="96" height="96">

# Issue Timeline

A local, read-only dashboard for Linear, GitHub Issues, and Jira Cloud. Browse issue activity by date, filter by assignee and creator, group by project, and open an issue to see its status history and comments.

![Issue Timeline showing 42 fictional issues with status bars, priorities, and pull request markers](docs/images/timeline.png)

## Try the demo

Install Node.js 24 or later, then run:

```sh
git clone https://github.com/limonrojo-nm/issue-timeline.git
cd issue-timeline
npm ci
npm run dev
```

You can also download the source ZIP from GitHub and run the npm commands inside the extracted folder.

Open [the demo](http://127.0.0.1:4317/?demo). It uses synthetic data and requires no account. Scroll horizontally to move through time. Select an issue bar to open its history. Use **Today** to return to the current range.

Search by ID or title to see matching issues in the current date range. Matches excluded by your filters appear under **Outside current filters**, even with project grouping off. Clear the search to return to the filtered view.

Use **De-emphasize** in an issue’s row or details to dim its label and timeline bars and move it to the bottom of its current group or the ungrouped list. Flagged Today issues appear first among the flagged issues there. The current sort order applies within each set. Toggle it again to restore the normal position. This preference is saved locally.

## Connect a tracker

Set the variables for one source in your process environment or in a local, ignored `.env.local`. Supply personal credentials through a credential manager when possible. Open [the dashboard](http://127.0.0.1:4317/) after starting or restarting the server.

| Source | Configuration |
| --- | --- |
| Linear | `TIMELINE_SOURCE=linear` (default), `LINEAR_TEAM_KEY`, and a read-only `LINEAR_API_KEY` with access to that team. An optional `GITHUB_TOKEN` enriches linked pull requests. |
| GitHub Issues | `TIMELINE_SOURCE=github` and `GITHUB_REPOSITORY=owner/repo`. Public repositories can be read anonymously. Use a user token with Issues read access for private repositories, higher API limits, and the **My issues** filter. |
| Jira Cloud | `TIMELINE_SOURCE=jira`, `JIRA_BASE_URL=https://your-site.atlassian.net`, `JIRA_PROJECT_KEY`, `JIRA_EMAIL`, and an Atlassian API token for basic authentication in `JIRA_API_TOKEN`. Use an account with Browse Projects access and permission to see the issues. |

Dates and times use the device’s time zone. GitHub shows open and closed status transitions. Jira shows workflow transitions. Linear also shows issue relationships, linked PRs, and its native priorities. GitHub and Jira select issues by creation, completion, or last update in the visible window and its buffer. Their ranges are cached in memory for five minutes. Linear also caches ranges and activity in the OS user cache directory. **Reload** bypasses the range cache. Set `TIMELINE_CACHE_DIR` to change the Linear cache directory.

The server binds to loopback. Each person runs their own copy with their own tracker access.

## Desktop on macOS

Use `npm run desktop:dev` for hot reload, or `npm run build` followed by `npm run desktop` for production mode. Run `npm run package:mac` to build the standalone app under `dist/`. Launch Electron with the same source environment variables. The desktop Settings dialog also supports saving the Linear team, Linear key, and optional GitHub token using macOS Keychain-backed storage for the credentials.

Use the terminal buttons to open a workspace shell or a separate shell for the selected issue. Shells start in the directory selected in Settings, `TIMELINE_WORKSPACE` when configured, or your home directory.

## Per-issue context

Choose a **Context folder** in desktop Settings, or set `TIMELINE_CONTEXT_DIR` to an absolute folder path before starting the app. Use a folder for your current tracker or repository. Select a live issue and open **Context** to read its local Markdown. Use **Reload context** after editing the file.

Save briefs under the lowercase issue ID, for example `eng-123/eng-123.en.md` and `eng-123/eng-123.es.md`. Each language falls back to files directly in the Context folder. The English view also accepts `eng-123.md` when the English-specific file is missing. For GitHub Issues, use the displayed ID, such as `gh-123.en.md`.

Write enough for someone to pick up the issue. Summarize the goal and acceptance criteria, link to the relevant code, specs, and pull requests, and record decisions, current status, and open questions or next steps. Generate the brief with your usual tools or write it by hand.

## Screenshots

The screenshots use fictional issues, people, projects, comments, pull requests, and terminal output.

### Grouped by project

![Timeline with the Atlas and Platform project groups expanded and other projects collapsed](docs/images/grouped-projects.png)

### Issue history

![Grouped timeline beside the selected issue’s status history, comments, and linked pull request](docs/images/issue-history.png)

### Workspace and issue terminals

![The timeline and issue history above two terminal docks showing sample test and diff output](docs/images/terminal-docks.png)

## Checks

Run `npm test` for the unit and adapter tests, then `npm run build` to verify the production build.

## Daily recap

With the GovUS workspace selected in desktop Settings, use **GovUS Today** in the main toolbar to open the daily Markdown independently of the selected issue. The app reads `.issue-timeline/today-YYYY-MM-DD.md` in the workspace, using the Argentina date. For a browser-only instance, set `TIMELINE_WORKSPACE` to the absolute workspace path.

Run `/gu-today` or `/gu-today --update` to publish the local copy. For GOV on Linear, opening the panel or clicking **Reload Today** fetches the linked Notion page through the local Claude work profile and automatically saves the refreshed Markdown. If Notion is unavailable, the panel shows the last saved copy. Use `/gu-today` to create the first local copy for the day.

Unfinished tickets in **Focus** without the Zzz flag appear first in their project with a subtle Today label. Select **Group Today** to move unfinished Focus tickets into one group above the projects. The normal date range and filters still apply.
