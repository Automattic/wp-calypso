import { getStaticSiteImportHost } from '@automattic/api-core';
import { sitePurchasesQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { useSearch } from '@tanstack/react-router';
import { __experimentalVStack as VStack } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import Notice, { NoticeActionButton, NoticeActionLink } from '../../../../components/notice';
import { wpcomLink } from '../../../../utils/link';
import { useMoveHandoff } from '../../hooks/use-move-handoff';
import { getHandoffErrorMessage } from '../../utils';
import type { StaticSiteImportSearch } from '../../types';
import type { Site } from '@automattic/api-core';

/** Tops the Overview, in place of the progress card, when a move fails. */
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

	const canRefund = !! refundUrl && ! handoff.isSuccess;
	const hasActions = canRequestHandoff || canRefund;

	return (
		<Notice
			variant="warning"
			title={ __( 'Your move stopped' ) }
			actions={
				hasActions && (
					<>
						{ canRequestHandoff && (
							<NoticeActionButton
								variant="solid"
								loading={ handoff.isPending }
								disabled={ handoff.isPending }
								onClick={ requestHandoff }
							>
								{ __( 'Let our team move it' ) }
							</NoticeActionButton>
						) }
						{ canRefund && (
							<NoticeActionLink href={ refundUrl }>{ __( 'Get a refund' ) }</NoticeActionLink>
						) }
					</>
				)
			}
		>
			<VStack spacing={ 2 }>
				<span>
					{ sourceHost
						? sprintf(
								/* translators: %s: the address of the site being moved, e.g. example.com. */
								__( 'Nothing is lost, and %s is still online.' ),
								sourceHost
							)
						: __( 'Nothing is lost, and your current site is still online.' ) }
				</span>
				{ handoff.isError && <span>{ getHandoffErrorMessage( handoff.error ) }</span> }
				{ handoff.isSuccess && (
					<span>
						{ __( 'Our team has your move. We’ll email you to finish moving your site.' ) }
					</span>
				) }
			</VStack>
		</Notice>
	);
}
