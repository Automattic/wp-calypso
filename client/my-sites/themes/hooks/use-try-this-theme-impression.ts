import { useEffect } from 'react';
import { useDispatch } from 'react-redux';
import { recordTracksEvent } from 'calypso/state/analytics/actions';
import type { TryThisThemeArm } from './use-try-this-theme-experiment';

export const TRY_THIS_THEME_IMPRESSION_EVENT = 'calypso_theme_try_impression';

export interface TryThisThemeImpression {
	/** Where the CTA area is shown: `showcase` (the theme grid) or `sheet` (a theme's page). */
	source: 'showcase' | 'sheet';
	/** The visitor's arm. Nothing is recorded until they are assigned one. */
	arm: TryThisThemeArm | null;
	/** The theme, on its sheet. */
	theme?: string;
	/** The theme's tier slug, such as `free` or `personal`, on its sheet, where it is waited for. */
	tier?: string;
	/** Whether the CTA area is shown at all, e.g. only for a theme that can be tried. */
	isEnabled?: boolean;
}

/**
 * Records that a visitor in the try-this-theme experiments was shown the place "Try this theme"
 * goes, in either arm: Try this theme in treatment, Get started in control. It is the experiments'
 * exposure, so the readout compares visitors who were shown the CTA area rather than every page
 * view. Recorded once per assignment, theme and source; on a sheet, once the theme's tier is known,
 * so every sheet exposure can be split by tier.
 * @param impression           What was shown, and to which arm.
 * @param impression.source    Where the CTA area is shown.
 * @param impression.arm       The visitor's arm.
 * @param impression.theme     The theme, on its sheet.
 * @param impression.tier      The theme's tier slug, on its sheet.
 * @param impression.isEnabled Whether the CTA area is shown at all.
 */
export function useTryThisThemeImpression( {
	source,
	arm,
	theme,
	tier,
	isEnabled = true,
}: TryThisThemeImpression ): void {
	const dispatch = useDispatch();

	useEffect( () => {
		if ( ! arm || ! isEnabled || ( source === 'sheet' && ! tier ) ) {
			return;
		}
		dispatch(
			recordTracksEvent( TRY_THIS_THEME_IMPRESSION_EVENT, {
				source,
				arm,
				theme,
				tier,
			} )
		);
	}, [ dispatch, source, arm, theme, tier, isEnabled ] );
}
