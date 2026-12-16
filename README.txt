Marina Bay's Cafe Money Counter

This is a static web app. It has no build step. Upload the files to a GitHub repository and turn on GitHub Pages.

To publish: create a new repository, upload everything inside this folder (keep the css, js and assets folders), then go to Settings, Pages, and choose the main branch and the root folder. Your app will be at https://your-username.github.io/your-repo/.

To turn on Google sync: in the Firebase console open project mbc-data-e96f2. Under Authentication, Sign-in method, enable Google. Under Authentication, Settings, Authorized domains, add your-username.github.io. Under Firestore Database, create the database if you have not, then open Rules and paste the contents of firestore.rules.

How it works: the count is saved on the device as you type, so it works offline and without signing in. When you sign in with Google, your current count and saved counts sync to Firestore under users/your-uid. The newest change wins.

Files: index.html is the page. css/styles.css is the look. js/app.js is the screen logic. js/store.js holds the denominations, math and local storage. js/cloud.js holds Firebase sign in and Firestore. js/firebase-config.js holds your Firebase keys. assets/logo.png is your logo. .nojekyll tells GitHub Pages to serve the files as they are.
