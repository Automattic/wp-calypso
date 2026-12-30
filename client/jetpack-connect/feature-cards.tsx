import {
	getFeatureCardData,
	getFeatureSelection,
	getSecondaryFeatureCardData,
} from './connection-content';
import automatticMark from './images/mark-automattic.svg';
import jetpackMark from './images/mark-jetpack.svg';
import wooMark from './images/mark-woo.svg';
import wordpressMark from './images/mark-wordpress.svg';
import type { FeatureCardData, FeatureCardKey } from './connection-content';
import type { FeatureCard } from 'calypso/components/connect-screen/features-section';

/**
 * The round brand mark for a feature card key, the same mark the header
 * logo uses for that brand. Every Jetpack-family card shares the Jetpack
 * mark, since its title already names the plugin. The `other` fallback
 * has no mark.
 */
function getLogoForCardKey( key: FeatureCardKey ): string | undefined {
	switch ( key ) {
		case 'migration':
			return wordpressMark;
		case 'a4a':
			return automatticMark;
		case 'woo':
			return wooMark;
		case 'jetpack':
		case 'jetpack-backup':
		case 'jetpack-protect':
		case 'jetpack-boost':
		case 'jetpack-search':
		case 'jetpack-social':
		case 'jetpack-videopress':
			return jetpackMark;
		case 'other':
		default:
			return undefined;
	}
}

function buildFeatureCards(
	pluginSlugs: readonly string[],
	getCardData: ( key: FeatureCardKey ) => FeatureCardData
): FeatureCard[] {
	return getFeatureSelection( pluginSlugs ).cardKeys.map( ( key ) => ( {
		id: key,
		logo: getLogoForCardKey( key ),
		...getCardData( key ),
	} ) );
}

/**
 * Build the FeaturesSection cards for the connector authorize page from
 * the `plugins` query parameter — picks up to three cards, plus migration
 * (per the family-priority rules in `getFeatureSelection`), and resolves
 * each one's mark, title, and one-line description.
 */
export function getConnectorFeatureCards( pluginSlugs: readonly string[] = [] ): FeatureCard[] {
	return buildFeatureCards( pluginSlugs, getFeatureCardData );
}

/**
 * Feature cards for secondary admin connections (not the connection owner).
 *
 * Secondary admin connections enable a narrower set of features than the
 * owner connection. The card selection reuses the same plugin-aware
 * family/priority system as first connections, but the copy reflects the
 * narrower scope (cloud management, activity log access).
 */
export function getSecondaryAdminFeatureCards(
	pluginSlugs: readonly string[] = []
): FeatureCard[] {
	return buildFeatureCards( pluginSlugs, getSecondaryFeatureCardData );
}
