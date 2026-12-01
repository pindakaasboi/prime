// Firebase web config. These values are public by design: they identify the project,
// access is controlled by Firebase Auth + the Firestore security rules.

const HOSTING_DOMAIN = 'primeup.web.app';

export const firebaseConfig = {
  apiKey: 'AIzaSyDF_-2BbnerSIdDT99Pk0peEKsNqnzDhvg',
  // On the live site, sign-in runs on our own domain. Safari blocks third-party storage,
  // so a redirect through firebaseapp.com would lose the login in the installed iPhone app.
  authDomain: location.hostname === HOSTING_DOMAIN ? HOSTING_DOMAIN : 'prime-m4b3v.firebaseapp.com',
  projectId: 'prime-m4b3v',
  storageBucket: 'prime-m4b3v.firebasestorage.app',
  messagingSenderId: '422840402475',
  appId: '1:422840402475:web:1189021fb038c462cf206e',
};
