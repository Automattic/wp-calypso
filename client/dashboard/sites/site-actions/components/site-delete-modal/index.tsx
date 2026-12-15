import { TrialPlans } from '@automattic/api-core';
import {
	p2HubP2sQuery,
	previewSiteDeleteMutation,
	siteDeleteMutation,
	sitePurchasesQuery,
	stagingSiteSyncStateQuery,
} from '@automattic/api-queries';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import {
	__experimentalText as Text,
	__experimentalVStack as VStack,
	Button,
	Modal,
} from '@wordpress/components';
import { DataForm } from '@wordpress/dataviews';
import { createInterpolateElement } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { Link } from '@wordpress/ui';
import { useState } from 'react';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { billingPurchasesRoute } from '../../../../app-dotcom/routes/me/billing/purchases/route';
import { ButtonStack } from '../../../../components/button-stack';
import Notice from '../../../../components/notice';
import RouterLinkButton from '../../../../components/router-link-button';
import { isDashboardBackport } from '../../../../utils/is-dashboard-backport';
import { wpcomLink } from '../../../../utils/link';
import { useSiteIsPreview } from '../../../hooks/use-site-is-preview';
import {
	getProductionSiteId,
	hasStagingSite,
	isStagingSiteSyncing,
} from '../../../staging-site/utils';
import type { Site } from '@automattic/api-core';
import type { Field } from '@wordpress/dataviews';

type SiteDeleteFormData = {
	domain: string;
};

const canDeleteSite = ( site: Site ) =>
	( site.is_wpcom_atomic || ! site.jetpack ) && ! site.is_vip && ! site.options?.p2_hub_blog_id;

const isTrialSite = ( site: Site ) =>
	site.plan?.product_slug && ( TrialPlans as string[] ).includes( site.plan?.product_slug );

function SiteDeleteWarningContent( { site, onClose }: { site: Site; onClose: () => void } ) {
	const { data: p2HubP2s } = useQuery( {
		...p2HubP2sQuery( site.ID, { limit: 1 } ),
		enabled: !! site.options?.p2_hub_blog_id && site.options?.is_wpforteams_site,
	} );

	const isAtomicRemovalInProgress = site.plan?.is_free && site.is_wpcom_atomic;
	const p2HubP2Count = p2HubP2s?.totalItems ?? 0;

	const renderWarningContent = () => {
		if ( isAtomicRemovalInProgress ) {
			return __(
				'We are still in the process of removing your previous plan. Please check back in a few minutes and you’ll be able to delete your site.'
			);
		}

		if ( p2HubP2Count ) {
			return sprintf(
				/* translators: %d is the number of P2 in your workspace */
				_n(
					'There is %d P2 in your workspace. Please delete it prior to deleting your workspace.',
					'There are %d P2s in your workspace. Please delete them prior to deleting your workspace.',
					p2HubP2Count
				),
				p2HubP2Count
			);
		}

		if ( isTrialSite( site ) ) {
			return __(
				'You have an active or expired free trial on your site. Please cancel this plan prior to deleting your site.'
			);
		}

		return __(
			'You have active paid upgrades on your site. Please cancel your upgrades prior to deleting your site.'
		);
	};

	const renderPrimaryButton = () => {
		const buttonProps = {
			__next40pxDefaultSize: true,
			variant: 'primary' as const,
		};

		if ( isAtomicRemovalInProgress ) {
			return (
				<Button { ...buttonProps } onClick={ onClose }>
					{ __( 'OK' ) }
				</Button>
			);
		}

		if ( p2HubP2Count ) {
			return (
				<Button { ...buttonProps } href={ site.URL }>
					{ __( 'Manage P2s' ) }
				</Button>
			);
		}

		if ( isDashboardBackport() ) {
			return (
				<Button { ...buttonProps } href={ `/purchases/subscriptions/${ site.slug }` }>
					{ isTrialSite( site ) ? __( 'Cancel trial' ) : __( 'Manage purchases' ) }
				</Button>
			);
		}

		return (
			<RouterLinkButton
				{ ...buttonProps }
				to={ billingPurchasesRoute.fullPath }
				search={ { site: site.ID } }
			>
				{ isTrialSite( site ) ? __( 'Cancel trial' ) : __( 'Manage purchases' ) }
			</RouterLinkButton>
		);
	};

	return (
		<>
			<Text as="p">{ renderWarningContent() }</Text>
			<ButtonStack justify="flex-end">
				{ ! isAtomicRemovalInProgress && (
					<Button __next40pxDefaultSize variant="tertiary" onClick={ onClose }>
						{ __( 'Cancel' ) }
					</Button>
				) }
				{ renderPrimaryButton() }
			</ButtonStack>
		</>
	);
}

function SiteDeleteConfirmContent( {
	site,
	isPreview,
	onClose,
}: {
	site: Site;
	isPreview: boolean;
	onClose: () => void;
} ) {
	const router = useRouter();
	const [ formData, setFormData ] = useState< SiteDeleteFormData >( { domain: '' } );
	// A preview site is torn down by the flow that built it, which only its owner may ask for.
	const mutation = useMutation(
		isPreview
			? withSnackbar( previewSiteDeleteMutation( site.ID ), {
					success: sprintf(
						/* translators: %s: site name */
						__( '%s is being deleted.' ),
						site.slug
					),
					error: { source: 'server' },
				} )
			: withSnackbar( siteDeleteMutation( site.ID ), {
					success: sprintf(
						/* translators: %s: site name */
						__( '%s has been deleted.' ),
						site.slug
					),
					error: { source: 'server' },
				} )
	);

	const productionSiteId = getProductionSiteId( site );
	const { data: stagingSiteSyncState } = useQuery( {
		...stagingSiteSyncStateQuery( productionSiteId ?? 0 ),
		enabled: !! productionSiteId && hasStagingSite( site ),
	} );
	const isSyncing = isStagingSiteSyncing( stagingSiteSyncState );

	const fields: Field< SiteDeleteFormData >[] = [
		{
			id: 'domain',
			label: __( 'Type the site domain to confirm' ),
			type: 'text' as const,
			description: sprintf(
				/* translators: %s: site domain */
				__( 'The site domain is: %s' ),
				site.slug
			),
		},
	];

	const form = {
		layout: { type: 'regular' as const },
		fields: [ 'domain' ],
	};

	const handleSubmit = ( e: React.FormEvent ) => {
		e.preventDefault();

		mutation.mutate( undefined, {
			onSuccess: () => {
				router.navigate( { to: '/sites' } );
			},
		} );
	};

	return (
		<>
			{ isSyncing && (
				<Notice variant="warning">
					<Text>
						{ __(
							'A sync is currently in progress. Deleting this site will cancel the sync and any unfinished changes will be lost.'
						) }
					</Text>
				</Notice>
			) }
			<Notice variant="warning">
				<Text>
					{ createInterpolateElement(
						__(
							'Before deleting your site, consider <link>exporting your content as a backup</link>.'
						),
						{
							link: (
								<Link
									openInNewTab
									href={ wpcomLink( `/export/${ site.slug }` ) }
									children={ null }
								/>
							),
						}
					) }
				</Text>
			</Notice>
			{ isPreview ? (
				<Text as="p">
					{ __(
						'This preview site and everything on it go offline within minutes. Deletion is irreversible.'
					) }
				</Text>
			) : (
				<>
					<Text as="p">
						{ __(
							'Deletion is irreversible and will permanently remove all site content — posts, pages, media, users, authors, domains, purchased upgrades, and premium themes.'
						) }
					</Text>
					<Text as="p">
						{ sprintf(
							/* translators: %s: site domain */
							__( 'Once deleted, your domain %s will also become unavailable.' ),
							site.slug
						) }
					</Text>
				</>
			) }
			<form onSubmit={ handleSubmit }>
				<VStack spacing={ 4 }>
					<DataForm< SiteDeleteFormData >
						data={ formData }
						fields={ fields }
						form={ form }
						onChange={ ( edits: Partial< SiteDeleteFormData > ) => {
							setFormData( ( data ) => ( { ...data, ...edits } ) );
						} }
					/>
					<ButtonStack justify="flex-end">
						<Button
							__next40pxDefaultSize
							variant="tertiary"
							disabled={ mutation.isPending || mutation.isSuccess }
							onClick={ onClose }
						>
							{ __( 'Cancel' ) }
						</Button>
						<Button
							__next40pxDefaultSize
							variant="primary"
							type="submit"
							isDestructive
							isBusy={ mutation.isPending || mutation.isSuccess }
							disabled={ formData.domain !== site.slug }
						>
							{ __( 'Delete site' ) }
						</Button>
					</ButtonStack>
				</VStack>
			</form>
		</>
	);
}

export default function SiteDeleteModal( { site, onClose }: { site: Site; onClose: () => void } ) {
	const { isLoading, data: hasPurchasesThatBlockSiteDeletion } = useQuery( {
		...sitePurchasesQuery( site.ID ),
		select: ( purchases ) => purchases.some( ( purchase ) => purchase.blocks_site_deletion ),
	} );

	// A preview site is a Free site on Atomic, but no plan is being removed from it.
	const { isLoading: isLoadingPreview, isPreview } = useSiteIsPreview( site );

	const canBeDeleted =
		isPreview ||
		( canDeleteSite( site ) &&
			! ( site.plan?.is_free && site.is_wpcom_atomic ) && // Can occur when atomic removal already in progress.
			! hasPurchasesThatBlockSiteDeletion );
	const title = canBeDeleted ? __( 'Delete site' ) : __( 'Unable to delete site' );

	if ( isLoading || isLoadingPreview ) {
		return null;
	}

	return (
		<Modal title={ title } size="medium" onRequestClose={ onClose }>
			<VStack spacing={ 4 }>
				{ canBeDeleted ? (
					<SiteDeleteConfirmContent site={ site } isPreview={ isPreview } onClose={ onClose } />
				) : (
					<SiteDeleteWarningContent site={ site } onClose={ onClose } />
				) }
			</VStack>
		</Modal>
	);
}
