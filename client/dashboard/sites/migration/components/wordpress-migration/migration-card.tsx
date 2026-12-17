import { Button } from '@wordpress/components';
import { __, isRTL } from '@wordpress/i18n';
import { Icon, arrowLeft, arrowRight, error, pending, people, published } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { addQueryArgs } from '@wordpress/url';
import { ButtonStack } from '../../../../components/button-stack';
import { Card, CardBody, CardFooter } from '../../../../components/card';
import { caution } from '../../../../components/notice/icons';
import RouterLinkButton from '../../../../components/router-link-button';
import { SectionHeader } from '../../../../components/section-header';
import { Text } from '../../../../components/text';
import { wpcomLink } from '../../../../utils/link';
import type { Site } from '@automattic/api-core';
import type { ComponentProps } from 'react';
import './style.scss';

export function MigrationCard( {
	title,
	description,
	decoration,
	back,
	actions,
	note,
	children,
}: {
	title: React.ReactNode;
	description?: React.ReactNode;
	decoration?: React.ReactNode;
	// A way back to the step before, ahead of the title.
	back?: { label: string; onClick?: () => void; href?: string; disabled?: boolean };
	actions?: React.ReactNode;
	note?: React.ReactNode;
	children?: React.ReactNode;
} ) {
	return (
		<Card>
			<CardBody>
				<Stack
					direction="column"
					gap="xl"
					className={ note ? 'wordpress-migration__above-note' : undefined }
				>
					<Stack direction="column" gap="lg">
						{ /* The description lines up with the rest of the card, not indented under the title's icon. */ }
						<Stack direction="column" gap="sm">
							<SectionHeader
								title={ title }
								decoration={
									back ? (
										<Stack gap="sm" align="center" justify="space-between">
											<Button
												size="small"
												icon={ isRTL() ? arrowRight : arrowLeft }
												label={ back.label }
												disabled={ back.disabled }
												onClick={ back.onClick }
												href={ back.href }
											/>
											{ decoration }
										</Stack>
									) : (
										decoration
									)
								}
								level={ 3 }
								className="wordpress-migration__card-header"
							/>
							{ description && <Text variant="muted">{ description }</Text> }
						</Stack>
						{ children }
					</Stack>
					{ actions && (
						<ButtonStack justify="flex-start" wrap>
							{ actions }
						</ButtonStack>
					) }
				</Stack>
			</CardBody>
			{ note && <CardFooter className="wordpress-migration__note">{ note }</CardFooter> }
		</Card>
	);
}

export function MigrationFooter( {
	site,
	cancelAction,
}: {
	site: Site;
	cancelAction: React.ReactNode;
} ) {
	return (
		<div className="wordpress-migration__footer-actions">
			<RouterLinkButton
				variant="link"
				className="wordpress-migration__note-link"
				to={ `/sites/${ site.slug }/migration-overview/assisted` }
			>
				{ __( 'Have our team handle this migration for you' ) }
			</RouterLinkButton>
			{ cancelAction }
		</div>
	);
}

/**
 * Back to entering the source's address in the Stepper, filled in but not checked, with this site kept as the destination.
 */
export function getChangeSourceUrl( site: Site, sourceUrl?: string | null ) {
	return addQueryArgs( wpcomLink( '/setup/site-migration/site-migration-identify' ), {
		siteId: site.ID,
		siteSlug: site.slug,
		from: sourceUrl ?? undefined,
		ref: 'hosting-migration-overview',
	} );
}

/**
 * A few short points in a migration card, each with its icon.
 */
export function IconList( {
	items,
}: {
	items: { icon: ComponentProps< typeof Icon >[ 'icon' ]; text: string }[];
} ) {
	return (
		<Stack direction="column" gap="md" render={ <ul /> } className="wordpress-migration__icon-list">
			{ items.map( ( { icon, text } ) => (
				<Stack gap="md" align="center" justify="flex-start" render={ <li /> } key={ text }>
					<span className="wordpress-migration__icon-list-icon">
						<Icon icon={ icon } size={ 16 } />
					</span>
					<Text>{ text }</Text>
				</Stack>
			) ) }
		</Stack>
	);
}

const STATUS_ICONS = { pending, warning: caution, error, success: published, team: people };

/**
 * A card's status, using the notices' own icons for warnings, errors and success, and people for our team.
 */
export function StatusIcon( { status }: { status: keyof typeof STATUS_ICONS } ) {
	return (
		<Icon
			icon={ STATUS_ICONS[ status ] }
			size={ 22 }
			// The icons are drawn on a 24-unit grid. Scaled to 22px they blur, so trim a unit from each side instead:
			// pixel for pixel, still centered, and the drawings sit well inside the trim.
			viewBox="1 1 22 22"
			className="wordpress-migration__status-icon"
		/>
	);
}
