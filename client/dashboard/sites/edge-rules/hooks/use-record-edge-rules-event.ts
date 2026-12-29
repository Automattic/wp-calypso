import { useAnalytics } from '../../../app/analytics';

/**
 * The rule and wizard properties edge rules events can have. Never add what a customer
 * typed: IP addresses, paths, URLs, domains, header names or values, or the rule's description.
 */
interface EdgeRulesEventProperties {
	rule_key?: string;
	preset?: string;
	mode?: 'add' | 'edit';
	step?: string;
}

/**
 * Records a Tracks event for a site's edge rules. It names the site itself, because an event
 * can fire after the user has left the site's pages, where it can't be read from the URL.
 */
export function useRecordEdgeRulesEvent( siteId: number ) {
	const { recordTracksEvent } = useAnalytics();

	return ( eventName: string, properties?: EdgeRulesEventProperties ) =>
		recordTracksEvent( eventName, { ...properties, blog_id: siteId, source: 'ui' } );
}
