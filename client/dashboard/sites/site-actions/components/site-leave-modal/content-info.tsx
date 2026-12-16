import {
	sitePurchasesQuery,
	siteCurrentUserQuery,
	siteUserDeleteMutation,
} from '@automattic/api-queries';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { __experimentalText as Text, Button } from '@wordpress/components';
import { DataForm } from '@wordpress/dataviews';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useRef, useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { useAuth } from '../../../../app/auth';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { billingPurchaseRoute } from '../../../../app-dotcom/routes/me/billing/purchases/purchase/route';
import { billingPurchasesRoute } from '../../../../app-dotcom/routes/me/billing/purchases/route';
import { ButtonStack } from '../../../../components/button-stack';
import InlineSupportLink from '../../../../components/inline-support-link';
import Notice from '../../../../components/notice';
import RouterLinkButton from '../../../../components/router-link-button';
import { isDashboardBackport } from '../../../../utils/is-dashboard-backport';
import type { Purchase, Site, User } from '@automattic/api-core';

interface ContentInfoProps {
	site: Site;
	onClose: () => void;
}

type SiteLeaveFormData = {
	confirmed: boolean;
};

function isSiteOwner( user: User, site: Site ) {
	return user.ID === site.site_owner;
}

interface ContentHasPurchasesCancelableProps extends ContentInfoProps {
	// Set only when exactly one purchase blocks leaving, so we can link straight to it.
	purchase?: Purchase;
}

function ContentHasPurchasesCancelable( {
	site,
	onClose,
	purchase,
}: ContentHasPurchasesCancelableProps ) {
	const { recordTracksEvent } = useAnalytics();

	const managePurchasesButtonProps = {
		__next40pxDefaultSize: true,
		text: __( 'Manage purchases' ),
		variant: 'primary' as const,
		onClick: () => {
			recordTracksEvent( 'calypso_dashboard_site_leave_modal_manage_purchases_click' );
		},
	};

	const renderManagePurchasesButton = () => {
		if ( isDashboardBackport() ) {
			return (
				<Button
					{ ...managePurchasesButtonProps }
					href={
						purchase
							? `/purchases/subscriptions/${ site.slug }/${ purchase.ID }`
							: `/purchases/subscriptions/${ site.slug }`
					}
				/>
			);
		}

		if ( purchase ) {
			return (
				<RouterLinkButton
					{ ...managePurchasesButtonProps }
					to={ billingPurchaseRoute.fullPath }
					params={ { purchaseId: purchase.ID } }
				/>
			);
		}

		return (
			<RouterLinkButton
				{ ...managePurchasesButtonProps }
				to={ billingPurchasesRoute.fullPath }
				search={ { site: site.ID } }
			/>
		);
	};

	return (
		<>
			<Stack direction="column">
				<Text>
					{ __(
						'You have active subscriptions associated with this site. These must be cancelled before you can leave the site.'
					) }
				</Text>
			</Stack>
			<ButtonStack justify="flex-end" expanded={ false }>
				<Button __next40pxDefaultSize variant="tertiary" onClick={ onClose }>
					{ __( 'Cancel' ) }
				</Button>
				{ renderManagePurchasesButton() }
			</ButtonStack>
		</>
	);
}

function ContentSiteOwner( { site, onClose }: ContentInfoProps ) {
	const { recordTracksEvent } = useAnalytics();

	return (
		<>
			<Stack direction="column">
				<Text>
					{ __(
						'You are the owner of this site. To leave you must first transfer ownership to another account.'
					) }
				</Text>
			</Stack>
			<ButtonStack justify="flex-end" expanded={ false }>
				<Button __next40pxDefaultSize variant="tertiary" onClick={ onClose }>
					{ __( 'Cancel' ) }
				</Button>
				<RouterLinkButton
					__next40pxDefaultSize
					variant="primary"
					to={ `/sites/${ site.slug }/settings/transfer-site` }
					onClick={ () =>
						recordTracksEvent( 'calypso_sites_dashboard_site_leave_modal_transfer_ownership_click' )
					}
				>
					{ __( 'Transfer ownership' ) }
				</RouterLinkButton>
			</ButtonStack>
		</>
	);
}

function ContentLeaveSite( { site, onClose }: ContentInfoProps ) {
	const router = useRouter();
	const { recordTracksEvent } = useAnalytics();
	const isSubmittingRef = useRef( false );

	// It gets external user ID (ID of user entity from site connected via Jetpack) from provided WPCOM user ID.
	const { data: me, isError: isMeError } = useQuery( siteCurrentUserQuery( site.ID ) );
	const deleteUserOptions = withSnackbar( siteUserDeleteMutation( site.ID ), {
		success: sprintf(
			/* translators: %s: site domain */
			__( 'You have left %s successfully.' ),
			site.slug
		),
		error: { source: 'server' },
	} );
	const mutation = useMutation( {
		...deleteUserOptions,
		onSuccess: ( ...args ) => {
			deleteUserOptions.onSuccess?.( ...args );
			recordTracksEvent( 'calypso_sites_dashboard_site_leave_modal_leave_site_success' );
		},
		onError: ( error ) => {
			recordTracksEvent( 'calypso_sites_dashboard_site_leave_modal_leave_site_error', {
				site_id: site.ID,
				error: error.name,
			} );
		},
	} );

	const [ formData, setFormData ] = useState< SiteLeaveFormData >( {
		confirmed: false,
	} );

	const isConfirmed = formData.confirmed;

	const handleSubmit = ( e: React.FormEvent ) => {
		e.preventDefault();
		if ( ! me || ! isConfirmed || isSubmittingRef.current ) {
			return;
		}

		isSubmittingRef.current = true;
		recordTracksEvent( 'calypso_sites_dashboard_site_leave_modal_leave_site_click' );

		mutation.mutate( me.id, {
			onSuccess: () => {
				router.navigate( { to: '/sites' } );
				onClose();
			},
			onError: onClose,
			onSettled: () => {
				isSubmittingRef.current = false;
			},
		} );
	};

	return (
		<form onSubmit={ handleSubmit }>
			<Stack direction="column" gap="xl">
				<Text as="p">
					{ createInterpolateElement(
						/* translators: <siteDomain />: site domain */
						__( 'Are you sure to leave the site <siteDomain />?' ),
						{
							siteDomain: <strong>{ site.slug }</strong>,
						}
					) }
				</Text>
				<Text as="p">
					{ __(
						'Leaving will remove your access to the site, including all content, users, domains, upgrades, and anything else you have access to.'
					) }
				</Text>
				{ site.is_wpcom_atomic && (
					<Text as="p">
						{ __(
							'Any content you authored will stay on the site and be reassigned to the site owner.'
						) }
					</Text>
				) }
				<Text as="p">
					{ __(
						'To regain access, a current administrator must re-invite you. Please confirm this is your intent before proceeding.'
					) }
				</Text>
				{ isMeError && (
					<Notice variant="error">
						{ createInterpolateElement(
							__(
								'We couldn’t reach your site, so you can’t leave it right now. Please try again later or <link>contact support</link>.'
							),
							{
								link: <InlineSupportLink supportContext="general-support-options" />,
							}
						) }
					</Notice>
				) }
				<DataForm< SiteLeaveFormData >
					data={ formData }
					fields={ [
						{
							id: 'confirmed',
							label: __( 'I understand the consequences of leaving' ),
							Edit: 'checkbox',
							isDisabled: ! me,
						},
					] }
					form={ { layout: { type: 'regular' as const }, fields: [ 'confirmed' ] } }
					onChange={ ( edits: Partial< SiteLeaveFormData > ) => {
						setFormData( ( data ) => ( { ...data, ...edits } ) );
					} }
				/>
				<ButtonStack justify="flex-end" expanded={ false }>
					<Button
						__next40pxDefaultSize
						variant="tertiary"
						disabled={ mutation.isPending }
						onClick={ onClose }
					>
						{ __( 'Cancel' ) }
					</Button>
					<Button
						__next40pxDefaultSize
						variant="primary"
						type="submit"
						disabled={ ! me || ! isConfirmed || mutation.isPending }
						isBusy={ mutation.isPending }
					>
						{ __( 'Leave site' ) }
					</Button>
				</ButtonStack>
			</Stack>
		</form>
	);
}

export default function ContentInfo( { site, onClose }: ContentInfoProps ) {
	const { user } = useAuth();
	const { data: purchasesCancelable, isLoading: isLoadingPurchasesCancelable } = useQuery( {
		...sitePurchasesQuery( site.ID ),
		select: ( purchases ) =>
			purchases.filter(
				( purchase ) =>
					purchase.user_id === user.ID &&
					( purchase.is_refundable || purchase.product_slug !== 'premium_theme' )
			),
	} );

	if ( isLoadingPurchasesCancelable ) {
		return null;
	}

	const renderContent = () => {
		if ( purchasesCancelable?.length ) {
			return (
				<ContentHasPurchasesCancelable
					site={ site }
					onClose={ onClose }
					purchase={ purchasesCancelable.length === 1 ? purchasesCancelable[ 0 ] : undefined }
				/>
			);
		}

		if ( isSiteOwner( user, site ) ) {
			return <ContentSiteOwner site={ site } onClose={ onClose } />;
		}

		return <ContentLeaveSite site={ site } onClose={ onClose } />;
	};

	return (
		<Stack direction="column" gap="xl">
			{ renderContent() }
		</Stack>
	);
}
