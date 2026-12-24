import { useCallback } from 'react';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { useSiteStartersContext } from 'calypso/site-starters/context';

type SiteStartersEventName =
	| 'calypso_site_starters_page_view'
	| 'calypso_site_starters_category_click'
	| 'calypso_site_starters_search'
	| 'calypso_site_starters_starter_click'
	| 'calypso_site_starters_preview_click'
	| 'calypso_site_starters_theme_click'
	| 'calypso_site_starters_customize_open'
	| 'calypso_site_starters_start_click'
	| 'calypso_site_starters_prompt_copy'
	| 'calypso_site_starters_prompt_copy_failed'
	| 'calypso_site_starters_prompt_modal_open'
	| 'calypso_site_starters_prompt_open';

/** The list a starter card was clicked in. */
export type StarterClickSource =
	'directory' | 'category' | 'search' | 'other_categories' | 'related';

/** Where Start with this design was used. */
export type StartClickSource = 'sidebar' | 'full_preview';

/** `auto` when Build with AI copies the prompt as it opens, `button` for the Copy button. */
export type PromptCopyTrigger = 'auto' | 'button';

type SiteStartersEventProperties = {
	slug?: string;
	category?: string;
	theme?: string;
	tool?: string;
	not_found?: true;
	search_term?: string;
	result_count?: number;
	scope?: 'category' | 'all';
	source?: StarterClickSource | StartClickSource;
	position?: number;
	question_count?: number;
	answered_count?: number;
	trigger?: PromptCopyTrigger;
};

/**
 * How many questions the visitor saw beside Start with this design, and how many they answered.
 */
export function getAnswerCounts( answers: string[] ) {
	return {
		question_count: answers.length,
		answered_count: answers.filter( ( answer ) => answer.trim() ).length,
	};
}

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
