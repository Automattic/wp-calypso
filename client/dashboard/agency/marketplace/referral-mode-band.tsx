import { userPreferenceOptimisticMutation, userPreferenceQuery } from '@automattic/api-queries';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
	__experimentalHeading as Heading,
	__experimentalText as Text,
	Button,
} from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useEffect, useRef } from 'react';
import { useAnalytics } from '../../app/analytics';
import { Card, CardBody } from '../../components/card';
import InlineSupportLink from '../../components/inline-support-link';
import addHostingArt from './images/referral/step-1-add-hosting.svg';
import addPressableArt from './images/referral/step-1-add-pressable.svg';
import addProductArt from './images/referral/step-1-add.svg';
import sendArt from './images/referral/step-2-send.svg';
import earnHostingArt from './images/referral/step-3-earn-hosting.svg';
import earnPressableArt from './images/referral/step-3-earn-pressable.svg';
import earnProductArt from './images/referral/step-3-earn.svg';
import {
	HOSTING_REFERRAL_COMMISSION_PERCENTAGE,
	PRODUCTS_REFERRAL_COMMISSION_PERCENTAGE,
} from './lib/referral-commission';

import './referral-mode-band.scss';

const FOLDED_PREFERENCE = 'a4a-marketplace-referral-band-folded';

const REFERRALS_HELP_URL =
	'https://agencieshelp.automattic.com/knowledge-base/referring-products-to-clients/';

export type ReferralModeBandKind = 'products' | 'hosting' | 'pressable';

const getCopy = ( kind: ReferralModeBandKind ) => {
	if ( kind === 'products' ) {
		return {
			headline: sprintf(
				/* translators: %d is the highest commission percentage. */
				__( 'Your client pays the retail price. You earn up to %d%% recurring commission.' ),
				PRODUCTS_REFERRAL_COMMISSION_PERCENTAGE
			),
			summary: sprintf(
				/* translators: <strong> marks the status at the start of the sentence; %d is the highest commission percentage. */
				__(
					'<strong>Referring to clients.</strong> Your client pays. You earn up to %d%% recurring commission.'
				),
				PRODUCTS_REFERRAL_COMMISSION_PERCENTAGE
			),
			addStep: __( 'Add products to a referral cart' ),
			addArt: addProductArt,
			earnArt: earnProductArt,
		};
	}
	return {
		headline: sprintf(
			/* translators: %d is the commission percentage. */
			__(
				'Your client pays the retail price. You earn %d%% recurring commission on their hosting.'
			),
			HOSTING_REFERRAL_COMMISSION_PERCENTAGE
		),
		summary: sprintf(
			/* translators: <strong> marks the status at the start of the sentence; %d is the commission percentage. */
			__(
				'<strong>Referring to clients.</strong> Your client pays. You earn %d%% recurring commission on hosting.'
			),
			HOSTING_REFERRAL_COMMISSION_PERCENTAGE
		),
		addStep: __( 'Add hosting to a referral cart' ),
		addArt: kind === 'pressable' ? addPressableArt : addHostingArt,
		earnArt: kind === 'pressable' ? earnPressableArt : earnHostingArt,
	};
};

export default function ReferralModeBand( { kind }: { kind: ReferralModeBandKind } ) {
	const { data: isFolded } = useQuery( userPreferenceQuery( FOLDED_PREFERENCE ) );
	const { mutate: setFolded } = useMutation(
		userPreferenceOptimisticMutation( FOLDED_PREFERENCE )
	);
	const copy = getCopy( kind );
	const { recordTracksEvent } = useAnalytics();

	// Folding swaps the whole band, so focus follows to the button that undoes it.
	const gotItRef = useRef< HTMLButtonElement >( null );
	const howItWorksRef = useRef< HTMLButtonElement >( null );
	const shouldMoveFocus = useRef( false );
	useEffect( () => {
		if ( ! shouldMoveFocus.current ) {
			return;
		}
		shouldMoveFocus.current = false;
		( isFolded ? howItWorksRef : gotItRef ).current?.focus();
	}, [ isFolded ] );

	const toggleFolded = ( folded: boolean ) => {
		recordTracksEvent(
			folded
				? 'calypso_a4a_marketplace_referral_band_got_it_click'
				: 'calypso_a4a_marketplace_referral_band_how_it_works_click',
			{ kind }
		);
		shouldMoveFocus.current = true;
		setFolded( folded );
	};

	if ( isFolded ) {
		return (
			<Card className="referral-mode-band" size="small">
				<CardBody>
					<Stack gap="md" align="center" justify="flex-start" wrap="wrap">
						<Text className="referral-mode-band__status">
							{ createInterpolateElement( copy.summary, { strong: <strong /> } ) }
						</Text>
						<Button ref={ howItWorksRef } variant="link" onClick={ () => toggleFolded( false ) }>
							{ __( 'How it works' ) }
						</Button>
					</Stack>
				</CardBody>
			</Card>
		);
	}

	const steps = [
		{ art: copy.addArt, caption: copy.addStep },
		{ art: sendArt, caption: __( 'Send your client a payment request' ) },
		{ art: copy.earnArt, caption: __( 'Earn quarterly on active subscriptions' ) },
	];

	return (
		<Card className="referral-mode-band">
			<div className="referral-mode-band__layout">
				<Stack
					direction="column"
					gap="md"
					align="flex-start"
					justify="flex-start"
					className="referral-mode-band__intro"
				>
					<Text
						className="referral-mode-band__status"
						size={ 12 }
						weight={ 500 }
						color="var( --referral-mode-band-theme )"
					>
						{ __( 'Referral mode is on' ) }
					</Text>
					<Heading level={ 2 } size={ 15 } weight={ 500 } className="referral-mode-band__headline">
						{ copy.headline }
					</Heading>
					<Stack gap="lg" align="center" justify="flex-start">
						<Button
							ref={ gotItRef }
							variant="secondary"
							size="compact"
							onClick={ () => toggleFolded( true ) }
						>
							{ __( 'Got it' ) }
						</Button>
						<InlineSupportLink
							supportLink={ REFERRALS_HELP_URL }
							forceOpenInHelpCenter
							onClick={ () =>
								recordTracksEvent( 'calypso_a4a_marketplace_referral_band_learn_more_click', {
									kind,
								} )
							}
						/>
					</Stack>
				</Stack>
				<ol className="referral-mode-band__steps">
					{ steps.map( ( step ) => (
						<li key={ step.caption } className="referral-mode-band__step">
							<img className="referral-mode-band__art" src={ step.art } alt="" />
							<Text className="referral-mode-band__caption">{ step.caption }</Text>
						</li>
					) ) }
				</ol>
			</div>
		</Card>
	);
}
