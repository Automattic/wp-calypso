import { useCallback } from 'react';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { useSiteStartersContext } from 'calypso/site-starters/context';

type SiteStartersEventName =
	| 'calypso_site_starters_page_view'
	| 'calypso_site_starters_category_click'
	| 'calypso_site_starters_starter_click'
	| 'calypso_site_starters_preview_click'
	| 'calypso_site_starters_theme_click'
	| 'calypso_site_starters_customize_open'
	| 'calypso_site_starters_customize_more'
	| 'calypso_site_starters_start_click'
	| 'calypso_site_starters_prompt_copy'
	| 'calypso_site_starters_prompt_modal_open'
	| 'calypso_site_starters_prompt_open';

type SiteStartersEventProperties = {
	slug?: string;
	category?: string;
	theme?: string;
	tool?: string;
};

/**
 * Records a site starters event with the page's `slug`, `category` and `locale`, unless the
 * properties override them, e.g. with the clicked starter or category.
 */
export function useRecordSiteStartersEvent() {
	const { locale, category, slug } = useSiteStartersContext();

	return useCallback(
		( eventName: SiteStartersEventName, properties: SiteStartersEventProperties = {} ) => {
			recordTracksEvent( eventName, { slug, category, locale, ...properties } );
		},
		[ locale, category, slug ]
	);
}
