import { Button, Icon } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { error, published } from '@wordpress/icons';
import { Link, Stack } from '@wordpress/ui';
import { ButtonStack } from '../../../../components/button-stack';
import { Card, CardBody } from '../../../../components/card';
import { Heading } from '../../../../components/heading';
import { Text } from '../../../../components/text';
import NewTabLabel from '../../../components/new-tab-label';
import { PARTNER_PROGRAM_GUIDE_URL } from '../../constants';
import type { RecordTracksEvent } from '../../../tiers/types';
import type { ReactNode } from 'react';

function ApplicationStatusCard( {
	decoration,
	label,
	heading,
	children,
}: {
	decoration: ReactNode;
	label: string;
	heading: string;
	children: ReactNode;
} ) {
	return (
		<Card>
			<CardBody>
				<Stack direction="column" gap="lg">
					<Stack gap="sm" align="center" justify="flex-start">
						{ decoration }
						<Text variant="heading-sm" tone="muted">
							{ label }
						</Text>
					</Stack>
					<Stack direction="column" gap="sm">
						<Heading level={ 2 } variant="heading-xl">
							{ heading }
						</Heading>
						{ children }
					</Stack>
				</Stack>
			</CardBody>
		</Card>
	);
}

export function PendingTierCard( {
	onRelaunchTour,
	tourLabel = __( 'Relaunch welcome tour' ),
	recordTracksEvent,
}: {
	onRelaunchTour?: () => void;
	tourLabel?: string;
	recordTracksEvent?: RecordTracksEvent;
} ) {
	return (
		<ApplicationStatusCard
			decoration={
				<Icon icon={ published } size={ 24 } style={ { color: 'var(--wp-admin-theme-color)' } } />
			}
			label={ __( 'Welcome' ) }
			heading={ __( 'We’re reviewing your account' ) }
		>
			<Text tone="muted">
				{ __(
					'While we review, you can’t make purchases yet, but feel free to explore the tools and set up your agency profile. Most are approved within one business day.'
				) }
			</Text>
			<ButtonStack justify="flex-start" style={ { paddingTop: '8px' } }>
				<Button
					size="compact"
					variant="primary"
					href={ PARTNER_PROGRAM_GUIDE_URL }
					target="_blank"
					rel="noreferrer"
					onClick={ () =>
						recordTracksEvent?.( 'calypso_a4a_overview_tier_card_program_guide_click' )
					}
				>
					<NewTabLabel>{ __( 'Read the partner program guide' ) }</NewTabLabel>
				</Button>
				{ onRelaunchTour && (
					<Button
						size="compact"
						variant="tertiary"
						onClick={ () => {
							recordTracksEvent?.( 'calypso_a4a_overview_relaunch_welcome_tour_click' );
							onRelaunchTour();
						} }
					>
						{ tourLabel }
					</Button>
				) }
			</ButtonStack>
		</ApplicationStatusCard>
	);
}

export function RejectedTierCard( {
	contactSupport,
	recordTracksEvent,
}: {
	contactSupport: string | ( () => void );
	recordTracksEvent?: RecordTracksEvent;
} ) {
	const onContactSupportClick = () =>
		recordTracksEvent?.( 'calypso_a4a_overview_contact_support_click' );

	return (
		<ApplicationStatusCard
			decoration={
				<Text tone="error">
					<Icon icon={ error } size={ 24 } fill="currentColor" />
				</Text>
			}
			label={ __( 'Application status' ) }
			heading={ __( 'Your application wasn’t approved' ) }
		>
			<Text tone="muted">
				{ __( 'We have not approved your application for the Automattic for Agencies program.' ) }
				<br />
				{ createInterpolateElement(
					__(
						'Please <a>contact support</a> to discuss this further if you think this was done in error.'
					),
					{
						a:
							typeof contactSupport === 'function' ? (
								<Button
									variant="link"
									onClick={ () => {
										onContactSupportClick();
										contactSupport();
									} }
								/>
							) : (
								<Link href={ contactSupport } onClick={ onContactSupportClick } />
							),
					}
				) }
			</Text>
		</ApplicationStatusCard>
	);
}
