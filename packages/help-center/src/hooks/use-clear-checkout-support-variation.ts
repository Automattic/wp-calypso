import { useDispatch, useSelect } from '@wordpress/data';
import { useEffect } from '@wordpress/element';
import { HELP_CENTER_STORE } from '../stores';
import type { HelpCenterSelect } from '@automattic/data-stores';

/**
 * Clears the checkout support experiment's variation outside checkout. It's kept while the Help
 * Center stays open and across reloads, so leaving checkout would otherwise keep its treatment,
 * such as premium support, on every page. A chat it started carries on without it.
 * @param sectionName The section the Help Center shows in.
 */
export function useClearCheckoutSupportVariation( sectionName: string ) {
	const checkoutSupportVariation = useSelect(
		( select ) => ( select( HELP_CENTER_STORE ) as HelpCenterSelect ).getCheckoutSupportVariation(),
		[]
	);
	const { setCheckoutSupportVariation } = useDispatch( HELP_CENTER_STORE );

	useEffect( () => {
		// No section yet isn't a page outside checkout.
		if ( checkoutSupportVariation && sectionName && sectionName !== 'checkout' ) {
			setCheckoutSupportVariation( undefined );
		}
	}, [ checkoutSupportVariation, sectionName, setCheckoutSupportVariation ] );
}
