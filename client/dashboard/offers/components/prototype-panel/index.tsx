import { Button, RadioControl, SelectControl, ToggleControl } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { useEffect, useState } from 'react';
import { getOffer, getOffers } from '../../data';
import { useAccountOffers } from '../../hooks/use-offer-status';
import { offersPrototypeActions, useOffersPrototype } from '../../store';
import type { BannerMode, OfferSurface } from '../../types';

import './style.scss';

/**
 * The local test tool. A floating panel, only present when the `dashboard/offers-prototype` flag is
 * on, that switches each offer surface on and off, picks the featured offer, sets the clock and
 * replays "first visit" states. Everything it changes is stored in this browser only.
 */
export function OffersPrototypePanel() {
	const [ isOpen, setIsOpen ] = useState( false );
	const state = useOffersPrototype();

	// Docked to the left edge, the app moves over to make room instead of sitting under it.
	useEffect( () => {
		const root = document.documentElement;
		root.classList.add( 'offers-proto-docked' );
		root.classList.toggle( 'offers-proto-docked--open', isOpen );
		return () => root.classList.remove( 'offers-proto-docked', 'offers-proto-docked--open' );
	}, [ isOpen ] );
	const ranked = useAccountOffers().slice( 0, 4 );

	const surfaces: { key: OfferSurface; label: string; help: string }[] = [
		{
			key: 'home',
			label: __( 'A · Home tab and banner' ),
			help: __( 'Landing page and nav item' ),
		},
		{ key: 'offersPage', label: __( 'B · Offers page' ), help: __( 'Nav item and /offers' ) },
		{
			key: 'notification',
			label: __( 'C · Offer notification' ),
			help: __( 'Bell and panel card' ),
		},
		{ key: 'splash', label: __( 'D · First-visit splash' ), help: __( 'Opens on first visit' ) },
	];

	return (
		<aside
			className={ isOpen ? 'offers-proto is-open' : 'offers-proto' }
			aria-label={ __( 'Offers prototype' ) }
		>
			<button
				type="button"
				className="offers-proto__toggle"
				aria-expanded={ isOpen }
				onClick={ () => setIsOpen( ( open ) => ! open ) }
			>
				<span className="offers-proto__chevron" aria-hidden="true">
					{ isOpen ? '‹' : '›' }
				</span>
				<span className="offers-proto__label">{ __( 'Prototype' ) }</span>
			</button>
			{ isOpen && (
				<div className="offers-proto__panel">
					<p className="offers-proto__intro">
						{ __( 'Local only. Placeholder offers, nothing is sent or billed.' ) }
					</p>

					<fieldset className="offers-proto__group">
						<legend>{ __( 'Surfaces' ) }</legend>
						{ surfaces.map( ( { key, label, help } ) => (
							<ToggleControl
								key={ key }
								label={ label }
								help={ help }
								checked={ state.surfaces[ key ] }
								onChange={ ( checked ) => offersPrototypeActions.setSurface( key, checked ) }
							/>
						) ) }
					</fieldset>

					<fieldset className="offers-proto__group">
						<legend>{ __( 'Targeting' ) }</legend>
						<ToggleControl
							label={ __( 'Only when relevant' ) }
							help={
								state.relevantOnly
									? __( 'An expired plan, or a free site. Otherwise nothing is promoted.' )
									: __( 'Always promote the offer picked below.' )
							}
							checked={ state.relevantOnly }
							onChange={ offersPrototypeActions.setRelevantOnly }
						/>
					</fieldset>

					{ state.relevantOnly && (
						<fieldset className="offers-proto__group">
							<legend>{ __( 'Banner offer' ) }</legend>
							<RadioControl
								label={ __( 'Banner offer' ) }
								hideLabelFromVision
								selected={ state.bannerMode }
								options={ [
									{ label: __( 'Free trial, for my newest free site' ), value: 'trial' },
									{ label: __( 'Best fit for this account' ), value: 'smart' },
								] }
								onChange={ ( value ) =>
									offersPrototypeActions.setBannerMode( value as BannerMode )
								}
							/>
							<ol className="offers-proto__ranking">
								{ ranked.map( ( candidate, index ) => (
									<li key={ `${ candidate.offerId }-${ candidate.site.url }` }>
										<strong>
											{ candidate.site.name } · { getOffer( candidate.offerId ).eyebrow }
										</strong>
										<span>
											{ candidate.score.toFixed( 2 ) } · { candidate.why.join( ', ' ) }
										</span>
										{ index === 0 && state.bannerMode === 'smart' && <em>{ __( 'Shown' ) }</em> }
									</li>
								) ) }
							</ol>
						</fieldset>
					) }

					<fieldset className="offers-proto__group">
						<legend>{ __( 'Splash frequency' ) }</legend>
						<ToggleControl
							label={ __( 'Show on every page refresh' ) }
							help={
								state.splashEveryLoad
									? __( 'Demo mode: it reopens on each reload.' )
									: __( 'Off: first visit only, then never again.' )
							}
							checked={ state.splashEveryLoad }
							onChange={ offersPrototypeActions.setSplashEveryLoad }
						/>
					</fieldset>

					<fieldset className="offers-proto__group">
						<legend>{ __( 'Featured offer' ) }</legend>
						<SelectControl
							label={ __( 'Promoted by the banner, splash and notification' ) }
							value={ state.featuredOfferId }
							options={ getOffers().map( ( offer ) => ( {
								value: offer.id,
								label: offer.headline,
							} ) ) }
							onChange={ offersPrototypeActions.setFeaturedOffer }
						/>
						<div className="offers-proto__row">
							<span>{ __( 'Ends in' ) }</span>
							{ [ 1, 24, 48 ].map( ( hours ) => (
								<Button
									key={ hours }
									size="small"
									variant="secondary"
									onClick={ () => offersPrototypeActions.setFeaturedDeadlineIn( hours ) }
								>
									{ hours === 1 ? __( '1h' ) : `${ hours }h` }
								</Button>
							) ) }
							<Button
								size="small"
								variant="secondary"
								isDestructive
								onClick={ () => offersPrototypeActions.setFeaturedDeadlineIn( 0 ) }
							>
								{ __( 'Expire now' ) }
							</Button>
						</div>
					</fieldset>

					<fieldset className="offers-proto__group">
						<legend>{ __( 'Replay' ) }</legend>
						<div className="offers-proto__row">
							<Button
								size="small"
								variant="secondary"
								onClick={ offersPrototypeActions.replaySplash }
							>
								{ __( 'Splash' ) }
							</Button>
							<Button
								size="small"
								variant="secondary"
								onClick={ offersPrototypeActions.relightNotification }
							>
								{ __( 'Light the bell' ) }
							</Button>
							<Button
								size="small"
								variant="secondary"
								onClick={ offersPrototypeActions.restoreBanner }
							>
								{ __( 'Show banner' ) }
							</Button>
						</div>
						<Button
							size="small"
							variant="tertiary"
							isDestructive
							onClick={ offersPrototypeActions.resetAll }
						>
							{ __( 'Reset to a brand-new visitor' ) }
						</Button>
					</fieldset>
				</div>
			) }
		</aside>
	);
}
