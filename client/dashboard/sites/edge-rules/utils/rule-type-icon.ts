import {
	arrowRight,
	bug,
	cloud,
	code,
	link,
	notAllowed,
	shield,
	unlock,
	update,
} from '@wordpress/icons';

export function getRuleTypeIcon( ruleKey: string ) {
	switch ( ruleKey ) {
		case 'managed.redirect':
			return arrowRight;
		case 'managed.rewrite':
			return update;
		case 'managed.request_header':
		case 'managed.response_header':
			return code;
		case 'managed.cache_bypass':
			return cloud;
		case 'managed.cache_ignore_args':
			return link;
		case 'managed.ip_allowlist':
			return unlock;
		case 'managed.block_ai_crawlers':
		case 'managed.challenge_ai_crawlers':
			return bug;
		case 'managed.block_bad_asns':
			return notAllowed;
		default:
			return shield;
	}
}
