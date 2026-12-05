import xss from 'xss';

// The CommonJS default includes the named API, but the package types declare only the function.
// Destructure it instead of using named imports, which native Node SSR cannot resolve.
const { FilterXSS, getDefaultWhiteList, safeAttrValue } = xss as unknown as typeof import('xss');

// Allowlist sanitizer for user HTML (rendered Markdown, post text). It runs the same way during
// SSR and in the browser, so pages are sanitized before they reach the client and hydrate unchanged.
const whiteList = getDefaultWhiteList();
whiteList.a = ['href', 'title', 'target', 'rel'];
whiteList.code = ['class'];
whiteList.pre = ['class'];
whiteList.span = ['class'];
whiteList.ol = ['start'];
whiteList.input = ['type', 'checked', 'disabled'];

// Only syntax-highlighting classes, so content can't pick up the app's layout utilities.
const HIGHLIGHT_CLASS = /^(hljs[\w-]*|language-[\w+#.-]+)$/;

const filter = new FilterXSS({
	whiteList,
	stripIgnoreTag: true,
	stripIgnoreTagBody: ['script', 'style'],
	safeAttrValue(tag, name, value, cssFilter) {
		if (name === 'class') {
			const classes = value.split(/\s+/).filter(Boolean);
			return classes.every((c) => HIGHLIGHT_CLASS.test(c)) ? classes.join(' ') : '';
		}
		if (tag === 'input' && name === 'type') return value === 'checkbox' ? value : '';
		return safeAttrValue(tag, name, value, cssFilter);
	}
});

export function sanitize(dirty: string): string {
	return filter.process(dirty);
}
