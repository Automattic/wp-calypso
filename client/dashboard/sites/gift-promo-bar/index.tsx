import { userPreferenceOptimisticMutation, userPreferenceQuery } from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { localizeUrl } from '@automattic/i18n-utils';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { createInterpolateElement, createPortal } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { close } from '@wordpress/icons';
import { useEffect } from 'react';
import { isBlackFriday2026Active } from 'calypso/lib/promotions/black-friday-2026';
import { useAnalytics } from '../../app/analytics';
import giftBox from './gift-box.png';

import './style.scss';

const PREFERENCE = 'hosting-dashboard-gift-promo-bar-dismissed';

let hasRecordedView = false;

export default function GiftPromoBar() {
	const isDesktop = useViewportMatch( 'medium' );
	const isEligible =
		isEnabled( 'wpcom-gift/dashboard-promo' ) && ! isBlackFriday2026Active() && ! isDesktop;
	const { data: dismissedAt } = useQuery( {
		...userPreferenceQuery( PREFERENCE ),
		enabled: isEligible,
	} );

	if ( ! isEligible || dismissedAt !== '' ) {
		return null;
	}

	return <GiftPromoBarContent />;
}

function GiftPromoBarContent() {
	const { recordTracksEvent } = useAnalytics();
	const { mutate: dismiss } = useMutation( userPreferenceOptimisticMutation( PREFERENCE ) );

	useEffect( () => {
		if ( hasRecordedView ) {
			return;
		}
		hasRecordedView = true;
		recordTracksEvent( 'calypso_wpcom_gift_dashboard_promo_bar_view' );
	}, [ recordTracksEvent ] );

	return createPortal(
		<aside className="dashboard-gift-promo-bar">
			<img src={ giftBox } alt="" height={ 44 } />
			<p>
				{ createInterpolateElement(
					__(
						'This holiday season, give someone special a site on WordPress.com. <a>Learn more.</a>'
					),
					{
						a: (
							// eslint-disable-next-line jsx-a11y/anchor-has-content
							<a
								href={ localizeUrl( 'https://wordpress.com/gift-a-website/' ) }
								target="_blank"
								rel="noreferrer"
								onClick={ () =>
									recordTracksEvent( 'calypso_wpcom_gift_dashboard_promo_bar_click' )
								}
							/>
						),
					}
				) }
			</p>
			<Button
				icon={ close }
				label={ __( 'Dismiss' ) }
				__next40pxDefaultSize
				onClick={ () => {
					recordTracksEvent( 'calypso_wpcom_gift_dashboard_promo_bar_dismiss' );
					dismiss( new Date().toISOString() );
				} }
			/>
		</aside>,
		document.body
	);
}
