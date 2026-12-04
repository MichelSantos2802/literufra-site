import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAEGfcvfhORyisQ9CpLfTc2oyciCLL4ZMM",
  authDomain: "literufra-site.firebaseapp.com",
  projectId: "literufra-site",
  storageBucket: "literufra-site.firebasestorage.app",
  messagingSenderId: "483360819468",
  appId: "1:483360819468:web:76577f3d60b3457e736129"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

export { app, auth, db, firebaseConfig };
