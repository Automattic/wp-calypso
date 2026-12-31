import { getAgentsManagerInlineData } from './get-agents-manager-inline-data';

/**
 * Whether to link to the site's Guidelines page. Only an explicit `false` hides
 * the link: Jetpack versions that predate the flag leave it out.
 */
export function hasGuidelinesPage(): boolean {
	return getAgentsManagerInlineData()?.hasGuidelines !== false;
}
