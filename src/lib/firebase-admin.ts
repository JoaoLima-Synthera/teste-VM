import * as admin from 'firebase-admin';

let db: admin.firestore.Firestore | null = null;

if (!admin.apps.length) {
    try {
        // Only initialize if we at least have a project ID
        if (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID) {
            admin.initializeApp({
                credential: admin.credential.cert({
                    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
                    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
                    // Handle escaped newlines in private key
                    privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
                }),
            });
            console.log("Firebase Admin Initialized");
            db = admin.firestore();
        } else {
            console.warn("Firebase Vars missing. Skipping Firebase Init.");
        }
    } catch (error) {
        console.warn("Firebase Admin Initialization Error:", error);
    }
} else {
    db = admin.firestore();
}

export { db };
