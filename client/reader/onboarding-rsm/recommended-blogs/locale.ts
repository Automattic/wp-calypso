import { getLocaleSlug } from 'i18n-calypso';

// The researched recommendations are English blogs, so other locales don't get them.
export const isRecommendedBlogsLocale = () => getLocaleSlug()?.startsWith( 'en' ) ?? false;
