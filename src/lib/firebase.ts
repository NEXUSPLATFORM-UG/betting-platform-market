import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyB6zqmfxFVjcetI4xxKR0zBMivZpFglchc",
  authDomain: "betmali.firebaseapp.com",
  projectId: "betmali",
  storageBucket: "betmali.firebasestorage.app",
  messagingSenderId: "495484094567",
  appId: "1:495484094567:web:266c2fe49813889a072cc2",
  measurementId: "G-R18459P2JE"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Enable offline persistence with multi-tab support.
// Falls back to regular Firestore if already initialized (HMR) or if
// the browser doesn't support IndexedDB (private mode, older browsers).
function initDb() {
  try {
    return initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch {
    return getFirestore(app);
  }
}

export const db = initDb();
export default app;
