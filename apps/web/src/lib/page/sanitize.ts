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
whiteList.span = ['class', 'style'];
whiteList.p = ['style', 'align'];
whiteList.div = ['align'];
for (const h of ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']) whiteList[h] = ['id'];
whiteList.ol = ['start'];
whiteList.input = ['type', 'checked', 'disabled'];

// Only syntax-highlighting classes, so content can't pick up the app's layout utilities.
const HIGHLIGHT_CLASS = /^(hljs[\w-]*|language-[\w+#.-]+)$/;

// Inline style: text colours and alignment with plain values only. No functions other than
// rgb()/hsl() with numeric arguments, so no url(), var(), expression() or escapes.
const COLOR = /^(#[0-9a-f]{3,8}|[a-z]{3,20}|(rgba?|hsla?)\((?:[\d\s.,%/]|deg)*\))$/i;
const ALIGN = /^(left|center|right|justify)$/i;
const css = { whiteList: { color: COLOR, 'background-color': COLOR, 'text-align': ALIGN } };

// Heading ids get a prefix, as on GitHub: an id also becomes a `window` property, and content
// must not define globals that scripts test for. Fragment links in the same content are
// rewritten to match, so in-post anchors keep working.
export const ID_PREFIX = 'user-content-';
const SLUG = /^[a-z0-9][\w-]{0,99}$/i;

const filter = new FilterXSS({
	whiteList,
	css,
	stripIgnoreTag: true,
	stripIgnoreTagBody: ['script', 'style'],
	safeAttrValue(tag, name, value, cssFilter) {
		if (name === 'class') {
			const classes = value.split(/\s+/).filter(Boolean);
			return classes.every((c) => HIGHLIGHT_CLASS.test(c)) ? classes.join(' ') : '';
		}
		if (name === 'id') return SLUG.test(value.trim()) ? ID_PREFIX + value.trim() : '';
		if (name === 'align') return ALIGN.test(value.trim()) ? value.trim().toLowerCase() : '';
		if (name === 'href' && /^#/.test(value.trim()) && SLUG.test(value.trim().slice(1))) {
			return '#' + ID_PREFIX + value.trim().slice(1);
		}
		// Same URL rules as `src`; js-xss checks only href and src.
		if (name === 'poster') return safeAttrValue(tag, 'src', value, cssFilter);
		if (tag === 'input' && name === 'type') return value === 'checkbox' ? value : '';
		return safeAttrValue(tag, name, value, cssFilter);
	}
});

export function sanitize(dirty: string): string {
	return filter.process(dirty);
}
