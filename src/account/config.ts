/**
 * The Firebase project behind the accounts. It knows who somebody is and keeps what belongs to them.
 * All values are public and open nothing by themselves; what a visitor may read and write is decided
 * by firestore.rules. Without project and key the page offers no accounts.
 * Never put a service account or a private key here.
 */
export const FIREBASE_PROJECT: string = 'snobbird-game';
export const FIREBASE_KEY: string = 'AIzaSyCXTlZ8c56ZNMI8AVwOQ8zwocmL2PQIl9E';

/**
 * The web client that belongs to the project's sign-in with Google, and the one address Google sends people
 * back to. The address has to stand among the redirect URIs of that client; elsewhere the button stays away.
 */
export const GOOGLE_CLIENT: string = '1019052154116-20r5gfsmrhqnec46h8uemgh3ke7oskgo.apps.googleusercontent.com';
export const GOOGLE_RETURN: string = 'https://mahmodfaqe.github.io/snobbird/';

export const READY = FIREBASE_PROJECT !== '' && FIREBASE_KEY !== '';
