import { createContext } from 'svelte';
import type { Provider } from './records.ts';
export const [getLibrary, setLibrary] = createContext<() => Provider | undefined>();
