// Prints the secrets ClipDock needs as environment variables (for Coolify). Nothing is written to disk.
import { randomBytes } from 'node:crypto';
const key = () => randomBytes(32).toString('base64');
console.log(`CLIP_ENCRYPTION_KEYS=${JSON.stringify({ v1: key() })}`);
console.log('CLIP_ACTIVE_KEY_ID=v1');
console.log(`CODE_HASH_KEY=${key()}`);
console.log(`RATE_LIMIT_HASH_KEY=${key()}`);
