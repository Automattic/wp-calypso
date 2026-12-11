import { Button, Modal } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { close } from '@wordpress/icons';
import { useEffect } from 'react';
import { useAnalytics } from '../../../app/analytics';
import { useFeaturedOffer } from '../../hooks/use-offer-status';
import { offersPrototypeActions, useOffersPrototype } from '../../store';
import { getOfferHeadline, getThemeClassName } from '../../utils';
import { OfferCreative } from '../offer-creative';
import { OfferCta } from '../offer-cta';
import { OfferPerks } from '../offer-perks';
import { OfferPill } from '../offer-pill';
import { OfferUrgency } from '../offer-urgency';

import './style.scss';

/**
 * Surface D, and the offer behind the notification (surface C).
 *
 * As the splash it opens by itself on a person's first visit and asks for a decision: it can't be
 * closed by clicking outside, only by "Maybe later", the close button or Escape. Opened from the
 * notification it's an ordinary dialog.
 */
export function OfferDialog() {
	const { recordTracksEvent } = useAnalytics();
	const { surfaces, splashSeen, dialogSource } = useOffersPrototype();
	const { offer, time, isLive, site } = useFeaturedOffer();

	const isAutoSplash = surfaces.splash && ! splashSeen;
	const source = dialogSource ?? ( isAutoSplash ? 'splash' : null );
	const isOpen = source !== null && isLive;

	useEffect( () => {
		if ( isOpen ) {
			recordTracksEvent( 'calypso_dashboard_offers_dialog_view', { offer_id: offer.id, source } );
		}
	}, [ isOpen, offer.id, source, recordTracksEvent ] );

	if ( ! isOpen ) {
		return null;
	}

	const close_ = ( reason: 'later' | 'close' | 'cta' ) => {
		recordTracksEvent( 'calypso_dashboard_offers_dialog_dismiss', {
			offer_id: offer.id,
			source,
			reason,
		} );
		offersPrototypeActions.closeDialog();
	};

	return (
		<Modal
			className="offers-dialog"
			overlayClassName="offers-dialog__overlay"
			contentLabel={ getOfferHeadline( offer, site ) }
			__experimentalHideHeader
			isDismissible={ false }
			shouldCloseOnClickOutside={ source !== 'splash' }
			onRequestClose={ () => close_( 'close' ) }
		>
			<div className={ `offers-dialog__layout ${ getThemeClassName( offer.theme ) }` }>
				<div className="offers-dialog__media">
					<OfferCreative offer={ offer } site={ site } />
				</div>
				<div className="offers-dialog__body">
					<Button
						className="offers-dialog__close"
						icon={ close }
						label={ __( 'Close' ) }
						onClick={ () => close_( 'close' ) }
					/>
					<OfferPill>{ offer.eyebrow }</OfferPill>
					<h2 className="offers-dialog__headline">{ getOfferHeadline( offer, site ) }</h2>
					<p className="offers-dialog__summary">{ offer.summary }</p>
					<OfferPerks perks={ offer.perks.slice( 0, 3 ) } />
					<OfferUrgency
						className="offers-dialog__countdown"
						offer={ offer }
						time={ time }
						size="small"
					/>
					<div className="offers-dialog__actions">
						<OfferCta offer={ offer } size="large" onClick={ () => close_( 'cta' ) } />
						<Button
							className="offers-dialog__later"
							variant="link"
							onClick={ () => close_( 'later' ) }
						>
							{ __( 'Maybe later' ) }
						</Button>
					</div>
					<p className="offers-dialog__fineprint">{ __( 'Terms apply.' ) }</p>
				</div>
			</div>
		</Modal>
	);
}
