import { getStaticSiteImportHost } from '@automattic/api-core';
import { sitePurchasesQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { useSearch } from '@tanstack/react-router';
import {
	Button,
	__experimentalHStack as HStack,
	__experimentalHeading as Heading,
	__experimentalText as Text,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { Icon, caution } from '@wordpress/icons';
import { Card, CardBody } from '../../../../components/card';
import Notice from '../../../../components/notice';
import { wpcomLink } from '../../../../utils/link';
import { useMoveHandoff } from '../../hooks/use-move-handoff';
import { getHandoffErrorMessage } from '../../utils';
import type { StaticSiteImportSearch } from '../../types';
import type { Site } from '@automattic/api-core';

/** Takes the place of the progress card when a move fails. */
export function StaticSiteImportFailed( { site }: { site: Site } ) {
	const search = useSearch( { strict: false } ) as StaticSiteImportSearch;
	const { handoff, requestHandoff, canRequestHandoff } = useMoveHandoff( site, search );
	const sourceHost = getStaticSiteImportHost( search.from );
	const { data: planPurchase } = useQuery( {
		...sitePurchasesQuery( site.ID ),
		select: ( purchases ) => purchases.find( ( purchase ) => purchase.is_plan ),
	} );
	// Cancelling the plan is where the refund happens; the classic path forwards to
	// whichever dashboard the customer uses. Without a plan there's nothing to refund.
	const refundUrl = planPurchase
		? wpcomLink( `/me/purchases/${ site.slug }/${ planPurchase.ID }/cancel` )
		: undefined;

	return (
		<Card>
			<CardBody>
				<VStack spacing={ 6 }>
					<HStack justify="flex-start" spacing={ 2 }>
						<Icon
							icon={ caution }
							size={ 24 }
							style={ { color: 'var(--dashboard__foreground-color-error)' } }
						/>
						<Heading level={ 2 } size={ 20 } weight={ 600 }>
							{ __( 'Your move stopped' ) }
						</Heading>
					</HStack>
					<Text>
						{ sourceHost
							? sprintf(
									/* translators: %s: the address of the site being moved, e.g. example.com. */
									__( 'Nothing is lost, and %s is still online.' ),
									sourceHost
								)
							: __( 'Nothing is lost, and your current site is still online.' ) }
					</Text>
					{ handoff.isError && (
						<Notice variant="error">{ getHandoffErrorMessage( handoff.error ) }</Notice>
					) }
					{ handoff.isSuccess ? (
						<Notice variant="success" title={ __( 'Our team has your move' ) }>
							{ __( 'We’ll email you to finish moving your site.' ) }
						</Notice>
					) : (
						<HStack justify="flex-start" spacing={ 4 } wrap>
							{ canRequestHandoff && (
								<Button
									__next40pxDefaultSize
									variant="primary"
									isBusy={ handoff.isPending }
									disabled={ handoff.isPending }
									onClick={ requestHandoff }
								>
									{ __( 'Let our team move it' ) }
								</Button>
							) }
							{ refundUrl && (
								<Button variant="link" href={ refundUrl }>
									{ __( 'Get a refund' ) }
								</Button>
							) }
						</HStack>
					) }
				</VStack>
			</CardBody>
		</Card>
	);
}
