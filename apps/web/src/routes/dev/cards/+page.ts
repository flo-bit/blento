// Drawn in the browser only during development (the examples read `location` for same-origin
// images). In a build the page renders on the server, so the load's 404 is the response status.
export const ssr = !import.meta.env.DEV;
