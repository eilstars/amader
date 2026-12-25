// For scripts/smoke.ts: lets the app's own Supabase backend run in Node by standing in for the
// phone-only AsyncStorage module. Each pretend phone passes its own storage anyway.
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(specifier, context, next) {
  if (specifier === '@react-native-async-storage/async-storage') return { url: 'data:text/javascript,export default { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} }', shortCircuit: true };
  return next(specifier, context);
}`));
