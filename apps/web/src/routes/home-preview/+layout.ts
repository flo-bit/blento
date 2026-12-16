import { dev } from '$app/env';

// Temporary review setting for the sampler and its local editor copies, not the saved designs.
export const load = () => ({ previewLight: dev });
