import {
	__experimentalHeading as Heading,
	__experimentalText as Text,
} from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { Badge, Stack } from '@wordpress/ui';
import clsx from 'clsx';
import { Card, CardBody } from '../../../../components/card';
import Divider from '../../../../components/divider';
import RouterLinkButton from '../../../../components/router-link-button';
import { getMarketplaceHostingSectionRoute } from '../../../utils/marketplace-paths';
import { HOST_ORDER, getHosts } from '../../utils/hosts';
import { CheckList } from '../content-sections';
import type { HostingSection } from '../../../utils/marketplace-paths';
import type { Host } from '../../utils/hosts';

interface HostCardsProps {
	/** What the agency owns of each host, shown as a badge on its card. */
	owned: Partial< Record< HostingSection, string > >;
	isReferralMode: boolean;
	onPick: ( host: HostingSection ) => void;
}

function getActionLabel( host: Host, isOwned: boolean ) {
	if ( host.key === 'vip' ) {
		return __( 'Explore VIP' );
	}
	if ( isOwned ) {
		return host.key === 'wpcom' ? __( 'Add more sites' ) : __( 'Manage my plan' );
	}
	return sprintf(
		/* translators: %s is the name of a hosting provider, e.g. Pressable. */
		__( 'Explore %s' ),
		host.name
	);
}

/**
 * The hosts side by side, each led by who it is for rather than a price:
 * WordPress.com is priced per site and Pressable per shared plan, so prices
 * wait for each host's own page.
 */
export default function HostCards( { owned, isReferralMode, onPick }: HostCardsProps ) {
	// Every brand block keeps room for a badge once one card has it, so the rows line up.
	const hasBadge = Object.values( owned ).some( Boolean );
	const hosts = getHosts();

	return (
		<div className="dashboard-marketplace-hosting__hosts">
			{ HOST_ORDER.map( ( key ) => {
				const host = hosts[ key ];
				const ownedLabel = owned[ host.key ];
				// Referrals are for a client, so what the agency owns doesn't change the action.
				const isOwned = !! ownedLabel && ! isReferralMode;
				return (
					<Card key={ host.key }>
						<CardBody>
							<Stack direction="column" gap="lg">
								<Stack
									direction="column"
									gap="sm"
									align="flex-start"
									justify="flex-start"
									className={ clsx( 'dashboard-marketplace-hosting__host-brand', {
										'has-badge': hasBadge,
									} ) }
								>
									<Text variant="muted">{ host.tier }</Text>
									<img
										src={ host.logo }
										alt={ host.name }
										className="dashboard-marketplace-hosting__host-logo"
									/>
									{ ownedLabel && <Badge intent="stable">{ ownedLabel }</Badge> }
								</Stack>
								<Text
									size={ 15 }
									lineHeight="22px"
									className="dashboard-marketplace-hosting__host-lead"
								>
									{ host.bestFor }
								</Text>
								<Stack
									direction="column"
									gap="sm"
									className={ `dashboard-marketplace-hosting__host-art is-${ host.key }` }
									aria-hidden="true"
								>
									<img src={ host.art } alt="" />
								</Stack>
								{ /* The column stretches the button; the inner stack centres its label. */ }
								<Stack direction="column" gap="sm">
									<RouterLinkButton
										variant="primary"
										__next40pxDefaultSize
										to={ getMarketplaceHostingSectionRoute( host.key ) }
										onClick={ () => onPick( host.key ) }
									>
										<Stack gap="sm" align="center" justify="center" style={ { width: '100%' } }>
											{ getActionLabel( host, isOwned ) }
										</Stack>
									</RouterLinkButton>
								</Stack>
								<Divider style={ { color: 'var(--dashboard-overview__divider-color)' } } />
								<Stack direction="column" gap="md">
									<Heading level={ 2 } size={ 13 } weight={ 500 }>
										{ __( 'What’s included' ) }
									</Heading>
									<CheckList items={ host.includes } />
								</Stack>
							</Stack>
						</CardBody>
					</Card>
				);
			} ) }
		</div>
	);
}
