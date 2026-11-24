import DOMPurify from 'dompurify';

const PURIFY_CONFIG = {
	ADD_TAGS: [ '#comment', 'wp-inner-block-slot' ],
	FORCE_BODY: true,
	FORBID_TAGS: [ 'iframe', 'object', 'embed', 'form', 'base', 'meta', 'style', 'script', 'link' ],
	ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto|tel):|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i,
};

export default function sanitize( html: string ) {
	return DOMPurify.sanitize( html, PURIFY_CONFIG );
}
