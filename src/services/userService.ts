import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { deleteUser, type User } from 'firebase/auth';
import { db } from '../lib/firebase';
import type { UserProfile } from '../types/user';

const USERS_COLLECTION = 'users';

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const docRef = doc(db, USERS_COLLECTION, uid);
  const docSnap = await getDoc(docRef);

  if (docSnap.exists()) {
    return docSnap.data() as UserProfile;
  } else {
    return null;
  }
}

export async function createUserProfile(uid: string, data: Omit<UserProfile, 'createdAt' | 'updatedAt'>): Promise<void> {
  const docRef = doc(db, USERS_COLLECTION, uid);
  const now = Date.now();
  
  await setDoc(docRef, {
    ...data,
    createdAt: now,
    updatedAt: now,
  });
}

export async function updateUserProfile(uid: string, data: Partial<UserProfile>): Promise<void> {
  const docRef = doc(db, USERS_COLLECTION, uid);
  
  await setDoc(docRef, {
    ...data,
    updatedAt: Date.now(),
  }, { merge: true });
}

async function deleteCollectionByUid(collectionName: string, uid: string): Promise<void> {
  const q = query(collection(db, collectionName), where('uid', '==', uid));
  const snap = await getDocs(q);
  if (snap.empty) return;

  const docs = snap.docs;
  for (let i = 0; i < docs.length; i += 400) {
    const batch = writeBatch(db);
    for (const d of docs.slice(i, i + 400)) {
      batch.delete(d.ref);
    }
    await batch.commit();
  }
}

/**
 * Permanently deletes all user-owned Firestore records and the Firebase Auth account.
 * Throws FirebaseAuthError (e.g. `auth/requires-recent-login`) if re-authentication is required.
 */
export async function deleteUserAccountPermanently(currentUser: User): Promise<void> {
  const uid = currentUser.uid;

  // 1. Delete Document Vault blobs subcollection under users/{uid}/documentBlobs
  const blobsSnap = await getDocs(collection(db, USERS_COLLECTION, uid, 'documentBlobs'));
  if (!blobsSnap.empty) {
    const blobDocs = blobsSnap.docs;
    for (let i = 0; i < blobDocs.length; i += 400) {
      const batch = writeBatch(db);
      for (const d of blobDocs.slice(i, i + 400)) {
        batch.delete(d.ref);
      }
      await batch.commit();
    }
  }

  // 2. Delete user-owned top-level collections matching firestore.rules
  await Promise.all([
    deleteCollectionByUid('documents', uid),
    deleteCollectionByUid('applications', uid),
    deleteCollectionByUid('tasks', uid),
    deleteCollectionByUid('activities', uid),
    deleteCollectionByUid('agentRuns', uid),
    deleteCollectionByUid('agentSessions', uid),
    deleteDoc(doc(db, 'agentSessions', uid)).catch(() => undefined),
  ]);

  // 3. Delete user profile document
  await deleteDoc(doc(db, USERS_COLLECTION, uid));

  // 4. Delete Firebase Auth user (may throw auth/requires-recent-login)
  await deleteUser(currentUser);
}
