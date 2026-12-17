import type { ReaderSidebarSection } from '@automattic/api-core';

export const HIDDEN_SECTIONS_PREFERENCE = 'reader-sidebar-hidden-sections';

const HIDEABLE_SECTIONS: ReaderSidebarSection[] = [ 'social', 'lists', 'tags' ];

/**
 * Puts a saved list in a fixed order, without duplicates or sections this version doesn't know.
 */
export function normalizeHiddenSections( sections?: string[] | null ): ReaderSidebarSection[] {
	return Array.isArray( sections )
		? HIDEABLE_SECTIONS.filter( ( section ) => sections.includes( section ) )
		: [];
}
