import { formatCurrency } from '@automattic/number-formatters';
import {
	Button,
	Modal,
	__experimentalText as Text,
	__experimentalHeading as Heading,
} from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Badge, Stack } from '@wordpress/ui';
import clsx from 'clsx';
import { useState, useEffect } from 'react';
import { ButtonStack } from '../../../../components/button-stack';
import { Card, CardBody } from '../../../../components/card';
import { useRowScroll } from '../../../components/showcase/row-arrows';
import { getAllTiers, TARGET_INFLUENCED_REVENUE } from '../../constants';
import getCurrentAgencyTier from '../../utils';
import type { AgencyTierType, AgencyTierStatus, RecordTracksEvent } from '../../types';

import '../../style.scss';

const TEXT_COLOR = 'var(--color-gray-700)';

export default function TierCards( {
	currentAgencyTierId,
	tierStatus,
	recordTracksEvent = () => {},
}: {
	currentAgencyTierId?: AgencyTierType;
	tierStatus?: AgencyTierStatus;
	recordTracksEvent?: RecordTracksEvent;
} ) {
	const currentTier = getCurrentAgencyTier( currentAgencyTierId );
	const currentTierLevel = currentTier?.level;

	const { rowRef, canScroll } = useRowScroll< HTMLDivElement >();

	const [ showEarlyAccessModal, setShowEarlyAccessModal ] = useState( false );
	const [ showTierProtectedModal, setShowTierProtectedModal ] = useState( false );

	const handleViewEarlyAccessInfo = () => {
		recordTracksEvent( 'calypso_a4a_agency_tier_early_access_learn_more_click', {
			agency_tier: currentAgencyTierId,
		} );
		setShowEarlyAccessModal( true );
	};

	const handleViewTierProtectedInfo = () => {
		recordTracksEvent( 'calypso_a4a_agency_tier_tier_protected_learn_more_click', {
			agency_tier: currentAgencyTierId,
		} );
		setShowTierProtectedModal( true );
	};

	const handleViewBenefits = ( tierId: string ) => {
		recordTracksEvent( 'calypso_a4a_agency_tier_view_benefits_click', {
			agency_tier: currentAgencyTierId,
		} );

		const element = document.getElementById( tierId );
		if ( element ) {
			element.scrollIntoView( { behavior: 'smooth' } );
		}
	};

	const isEarlyAccess = tierStatus === 'early_access';
	const isTierProtected = tierStatus === 'tier_protected';

	// Scroll so the current tier stays selected while previous tiers remain visible.
	// Level 0 is already at the natural scroll start — only scroll for higher tiers.
	useEffect( () => {
		const container = rowRef.current;
		if ( ! container || ! currentTierLevel ) {
			return;
		}
		const currentCard = container.querySelector< HTMLElement >( '[data-is-current-tier="true"]' );
		if ( currentCard ) {
			const containerStyles = getComputedStyle( container );
			const isRTL = containerStyles.direction === 'rtl';
			const containerRect = container.getBoundingClientRect();
			const cardRect = currentCard.getBoundingClientRect();
			const previousCard = currentCard.previousElementSibling;
			const cardGap = Number.parseFloat( containerStyles.columnGap ) || 0;
			const previousTierOffset =
				previousCard instanceof HTMLElement
					? previousCard.getBoundingClientRect().width + cardGap
					: 0;
			const availableInlineSpace = Math.max( containerRect.width - cardRect.width, 0 );
			const visiblePreviousTierOffset = Math.min( previousTierOffset, availableInlineSpace / 2 );
			const scrollOffset = isRTL
				? cardRect.right - containerRect.right + visiblePreviousTierOffset
				: cardRect.left - containerRect.left - visiblePreviousTierOffset;

			container.scrollLeft += scrollOffset;
		}
	}, [ currentTierLevel, rowRef ] );

	const cards = getAllTiers().map( ( tier ) => {
		const hasLowerTier = currentTier && currentTier.level > tier.level;
		const hasHigherTier = currentTier && currentTier.level < tier.level;
		const isCurrentTier = currentTier?.id === tier.id;
		const isSecondary = hasLowerTier || hasHigherTier;

		return (
			<div
				key={ tier.id }
				className={ clsx( 'tier-card-wrapper', hasLowerTier && 'is-lower-tier' ) }
				data-is-current-tier={ isCurrentTier ? 'true' : undefined }
			>
				<Card
					style={ {
						width: '100%',
						height: '100%',
						display: 'flex',
						flexDirection: 'column',
						...( isCurrentTier && {
							boxShadow: 'inset 0 0 0 1px var(--color-primary-50)',
						} ),
					} }
				>
					<CardBody style={ { display: 'flex', flexDirection: 'column', height: '100%' } }>
						<Stack direction="column" gap="xs" justify="flex-start" style={ { flex: 1 } }>
							<Stack
								gap="sm"
								align="center"
								justify="space-between"
								style={ { marginBlockEnd: '4px' } }
							>
								<Heading level={ 3 } weight={ 500 }>
									{ tier.name }
								</Heading>
								{ isCurrentTier && ! isEarlyAccess && (
									<Badge
										style={ { minWidth: 'fit-content' } }
										intent="draft"
										children={ __( 'Your tier' ) }
									/>
								) }
							</Stack>
							{ isCurrentTier && isEarlyAccess && (
								<Badge
									style={ { width: 'fit-content' } }
									intent="draft"
									children={ __( 'Your tier — Early access' ) }
								/>
							) }
							<Text color={ TEXT_COLOR }>{ tier.description }</Text>
							{ isCurrentTier && isEarlyAccess && (
								<Text color={ TEXT_COLOR } style={ { fontStyle: 'italic' } } weight={ 700 }>
									{ createInterpolateElement( __( 'You’re in early. <a>Learn more</a>' ), {
										a: (
											<Button onClick={ handleViewEarlyAccessInfo } variant="link">
												{ __( 'Learn more.' ) }
											</Button>
										),
									} ) }
								</Text>
							) }
							{ isCurrentTier && isTierProtected && (
								<Text color={ TEXT_COLOR } style={ { fontStyle: 'italic' } } weight={ 700 }>
									{ createInterpolateElement(
										__( 'Your tier level is protected. <a>Learn more</a>' ),
										{
											a: (
												<Button onClick={ handleViewTierProtectedInfo } variant="link">
													{ __( 'Learn more.' ) }
												</Button>
											),
										}
									) }
								</Text>
							) }
						</Stack>
						<Stack
							direction="column"
							gap="xs"
							justify="flex-start"
							style={ { flex: 1, marginBlockStart: '8px' } }
						>
							<Text color={ TEXT_COLOR } weight={ 700 }>
								{ tier.heading }
							</Text>
							<Text color={ TEXT_COLOR }>{ tier.subheading }</Text>
						</Stack>
						<Button
							onClick={ () => handleViewBenefits( tier.id as string ) }
							variant={ isSecondary ? 'secondary' : 'primary' }
							size="compact"
							style={ { marginBlockStart: '24px', alignSelf: 'flex-start' } }
						>
							{ hasHigherTier ? __( 'See what you’ll unlock' ) : __( 'View your benefits' ) }
						</Button>
					</CardBody>
				</Card>
			</div>
		);
	} );

	return (
		<>
			<div
				ref={ rowRef }
				className={ clsx( 'tier-cards-container', {
					'can-back': canScroll.back,
					'can-forward': canScroll.forward,
				} ) }
			>
				{ cards }
			</div>
			{ showEarlyAccessModal && currentTier && (
				<Modal
					isDismissible
					size="medium"
					onRequestClose={ () => setShowEarlyAccessModal( false ) }
					title={ __( 'You’ve been granted early access' ) }
				>
					<Stack direction="column" gap="2xl">
						<Text>
							{ sprintf(
								/* translators: %s is the tier name */
								__(
									'You’ve been given early access to the %s tier in recognition of your partnership with Automattic. This is your head start to unlock powerful benefits, tools, and resources.'
								),
								currentTier.name
							) }
						</Text>
						<Text>
							{ createInterpolateElement(
								sprintf(
									/* translators: %s is the influenced revenue */
									__(
										'To make the most of your early access and stay on track toward your %s Influenced Automattic Revenue goal, <b>stay connected with your Partner Manager</b>. Your manager is here to help you reach that goal by providing strategic guidance, growth opportunities, and ensure you maximize every advantage during this phase.'
									),
									formatCurrency( TARGET_INFLUENCED_REVENUE[ currentTier.id ], 'USD' )
								),
								{
									b: <strong />,
								}
							) }
						</Text>
						<ButtonStack justify="flex-end">
							<Button variant="primary" onClick={ () => setShowEarlyAccessModal( false ) }>
								{ __( 'Got it' ) }
							</Button>
						</ButtonStack>
					</Stack>
				</Modal>
			) }
			{ showTierProtectedModal && currentTier && (
				<Modal
					isDismissible
					size="medium"
					onRequestClose={ () => setShowTierProtectedModal( false ) }
					title={ __( 'Your tier level is protected' ) }
				>
					<Stack direction="column" gap="2xl">
						<Text>
							{ sprintf(
								/* translators: %s is the tier name */
								__(
									'You earned the %s tier in the previous year, and your tier level is protected for the current year. This means you will not be downgraded during this year, regardless of your current influenced revenue.'
								),
								currentTier.name
							) }
						</Text>
						<Text>
							{ __(
								'You can still move up to a higher tier if your influenced revenue qualifies. However, if you do not meet the minimum requirements for this tier, any downgrade will only occur when the next year’s cycle begins in January. This protection ensures you can continue to enjoy your current tier benefits throughout the year.'
							) }
						</Text>
						<ButtonStack justify="flex-end">
							<Button variant="primary" onClick={ () => setShowTierProtectedModal( false ) }>
								{ __( 'Got it' ) }
							</Button>
						</ButtonStack>
					</Stack>
				</Modal>
			) }
		</>
	);
}
