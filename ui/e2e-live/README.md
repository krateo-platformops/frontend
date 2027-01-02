# The live suite

Checks an installed portal by its address. It needs nothing else: no provider, cluster or page list.

```sh
# with a test account that has a username and password
PORTAL_URL=https://portal.example.com PORTAL_USERNAME=… PORTAL_PASSWORD=… npm run e2e:live

# through an identity provider: a browser window opens and a person signs in
PORTAL_URL=https://portal.example.com PORTAL_SIGN_IN=person npm run e2e:live
```

It opens every page the signed-in person's navigation lists, on a desktop and a phone screen, in English and Italian. A page fails when it:

- doesn't finish loading, is empty, or opens another page;
- shows a failed, missing or timed-out part;
- shows a message key, `[object Object]`, `NaN` or `Invalid Date`;
- raises a script error, or gets a 401 or a 5xx answer;
- never opens the stream that tells it of changes;
- scrolls sideways.

A part the person isn't allowed to read is noted, not failed.

**It changes nothing.** Every write the portal attempts is refused in the browser, and the run fails and names it. The session is never written to disk: traces and videos are off.

**Missing pages.** The navigation lists only what is installed. To notice a page that never arrived, compare with another installation of the same release: `PORTAL_EXPECTED_PAGES=path/to/its/report.json`.

**Not checked:** pages that need an object to open, such as one composition's detail. The report lists them.

Results: `report.md`, `report.json` and a screenshot of each failing page in `test-results/e2e-live` (`LIVE_OUTPUT` changes it).

`e2e/liveWalk.spec.ts` runs the same checks on stubbed portals, each broken in one way, in every pull request.
