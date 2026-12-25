/**
 * The Firebase project behind the accounts. It knows who somebody is and keeps what belongs to them.
 * Both values are public and open nothing by themselves; what a visitor may read and write is decided
 * by firestore.rules. While one of them is empty the page offers no accounts.
 * Never put a service account or a private key here.
 */
export const FIREBASE_PROJECT: string = 'snobbird-game';
export const FIREBASE_KEY: string = 'AIzaSyCXTlZ8c56ZNMI8AVwOQ8zwocmL2PQIl9E';

export const READY = FIREBASE_PROJECT !== '' && FIREBASE_KEY !== '';
