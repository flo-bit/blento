// Install before modules capture fetch. Individual tests can still stub it and restore this default.
if (import.meta.env.MODE !== 'record') {
	globalThis.fetch = async (input) => {
		throw new TypeError(`Unmocked fetch: ${input instanceof Request ? input.url : input}`);
	};
}
