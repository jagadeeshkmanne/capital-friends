# The app on the Google script's own link

The same app as on capitalfriends.in, opened from `script.google.com`. It needs no website, no domain and no GitHub to open. Everyone sees the same sheet and the same data as on the website.

**Deploy:** `deploy-all.sh` updates it at the end of every deploy of the app or the server. Alone: `./deploy-script.sh` (the first run makes the link and writes it to `deployment-id.txt`; later runs update the same link).
The website and the API it calls have deployments of their own, which `deploy-script.sh` does not touch.

## How it works

- `app-build.mjs` builds the app of `react-app` into one file. What has to be different inside a page of Google's is changed while building, from the list `EDITS`; nothing in `react-app` itself is changed. When the app's code changes so that a line of that list no longer fits, the build stops and says which one.
- `build.mjs` copies the files of `gas-webapp` into a temporary folder, adds `AppPage.js` and the app (zipped, in pieces), and lets `doGet` open the app.
- `page.html` is the page people open. It gets the pieces through Google's own bridge (`google.script.run`), keeps them in the browser until the next build, and starts the app.
- `AppPage.js` has the three functions of that page: the page, one piece of the app, and the person's own token for the files the app keeps in their Google Drive.

## Inside the second address (`?in=gh`)

[jagadeeshkmanne.github.io/app](https://jagadeeshkmanne.github.io/app/) (`github-copy/app.html`) shows this page inside its own, so people see that address and not `script.google.com`. Google asks who it is on its own pages, which never open inside another page: so the first time the person goes there and comes back with "Continue to your app".

- Only for `?in=gh` the page may be shown inside another one. It then first asks who is around it, and shows nothing to any other website.
- Chrome and Edge can do this, on a computer and on Android. Safari (every browser on an iPhone) and Firefox do not tell a page inside another one who is signed in to Google: there `/app` opens the plain link.

## What is different from the website

- Google shows a notice on top: "This application was created by a Google Apps Script user".
- No notifications and no "Install app".
- In a browser signed in to several Google accounts, Google may open it with the wrong one. An incognito window with one account works.
- Safari keeps nothing for such a page, so the app is fetched each time it is opened.

Google allows 200 versions of one script. Each deploy makes one; old ones can be deleted in the script's editor under Project history.
