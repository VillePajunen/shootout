// App configuration. Each repository keeps its own copy of this file; it is not overwritten on updates.

// Environment: "prod" for the real app (repository shootout), "test" for the test copy
// (repository shootout-test). The test copy shows a TESTI badge and keeps its data separate.
window.APP_ENV = "prod";

// Firebase web config for live following (Firebase console → Project settings → Your apps).
// These values are public identifiers, not secrets; access is controlled by database.rules.json
// and the API key's website restriction in Google Cloud.
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyDH_WyS7BXuSJ4xECGqjQoNP9VMxUi5vto",
  authDomain: "shootout-a47ce.firebaseapp.com",
  databaseURL: "https://shootout-a47ce-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "shootout-a47ce",
  storageBucket: "shootout-a47ce.firebasestorage.app",
  messagingSenderId: "490936972085",
  appId: "1:490936972085:web:ff65ba6da63c927beed27c"
};

// Optional: public URL of the app for QR codes. Leave empty for the web version
// (the current address is used). Needed in an app-store build, where the app runs locally.
window.APP_URL = "";
