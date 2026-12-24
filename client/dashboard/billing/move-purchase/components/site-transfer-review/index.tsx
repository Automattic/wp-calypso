import {
	purchaseSiteTransferMutation,
	purchaseSiteTransferPreviewQuery,
} from '@automattic/api-queries';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Button, CheckboxControl, Spinner } from '@wordpress/components';
import { __, _x, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useEffect, useRef, useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { billingPurchaseRoute } from '../../../../app-dotcom/routes/me/billing/purchases/purchase/route';
import { ButtonStack } from '../../../../components/button-stack';
import { Card, CardBody } from '../../../../components/card';
import { Heading } from '../../../../components/heading';
import Notice, { NoticeActionButton } from '../../../../components/notice';
import { SectionHeader } from '../../../../components/section-header';
import SiteIcon from '../../../../components/site-icon';
import { Text } from '../../../../components/text';
import { getTitleForDisplay, isDotcomPlan } from '../../../../utils/purchase';
import { getSiteDisplayUrl } from '../../../../utils/site-url';
import {
	getCompanionItems,
	getDefaultSelection,
	getSelectedSubscriptionIds,
	getVisibleWarnings,
	isBundledItem,
	isItemSelected,
} from '../../utils/selection';
import {
	SiteTransferHelpButton,
	shouldOfferSiteTransferHelp,
	useSiteTransferHelpText,
} from '../site-transfer-help-button';
import type {
	Purchase,
	Site,
	SiteTransferIssue,
	SiteTransferItem,
	SiteTransferPreview,
} from '@automattic/api-core';

interface SiteTransferReviewProps {
	purchase: Purchase;
	targetSite: Site;
	onChangeSite: () => void;
}

function IssueList( { issues }: { issues: SiteTransferIssue[] } ) {
	if ( issues.length === 1 ) {
		return <Text render={ <p /> }>{ issues[ 0 ].message }</Text>;
	}

	return (
		<ul className="move-purchase__issue-list">
			{ issues.map( ( issue ) => (
				<li key={ `${ issue.code }:${ issue.subscription_ids?.join( ',' ) ?? '' }` }>
					{ issue.message }
				</li>
			) ) }
		</ul>
	);
}

function getCompanionHelp( item: SiteTransferItem, isBundled: boolean ): string {
	if ( item.blocker ) {
		return item.blocker.message;
	}

	const help = [];
	if ( isBundled ) {
		help.push( __( 'Registered with this plan’s free domain credit.' ) );
	}
	if ( item.product_names.length > 0 ) {
		help.push(
			sprintf(
				// translators: %s is a comma-separated list of products, e.g. "Domain Registration, Professional Email".
				__( 'Includes %s.' ),
				item.product_names.join( ', ' )
			)
		);
	}
	return help.join( ' ' );
}

// WP REST (wpcom/v2) errors carry their code as `code`; v1.x errors use `error`.
function getErrorCode( error: Error ): string | undefined {
	if ( 'code' in error && typeof error.code === 'string' ) {
		return error.code;
	}
	return 'error' in error && typeof error.error === 'string' ? error.error : undefined;
}

function SiteSummary( { label, children }: { label: string; children: React.ReactNode } ) {
	return (
		<Stack direction="column" gap="xs">
			<Text tone="muted">{ label }</Text>
			{ children }
		</Stack>
	);
}

function getMoveDescription( purchase: Purchase, preview: SiteTransferPreview ): string {
	if ( isDotcomPlan( purchase ) ) {
		return __(
			'The plan’s features move to the new site and leave the current one. The renewal date and price stay the same.'
		);
	}

	if ( preview.primary && preview.primary.product_names.length > 1 ) {
		return __(
			'The domain and any email subscriptions for it move together. The renewal date and price stay the same.'
		);
	}

	return __( 'The renewal date and price stay the same.' );
}

export function SiteTransferReview( {
	purchase,
	targetSite,
	onChangeSite,
}: SiteTransferReviewProps ) {
	const navigate = useNavigate();
	const { recordTracksEvent } = useAnalytics();
	const helpText = useSiteTransferHelpText();
	const {
		data: preview,
		error: previewError,
		isLoading: isPreviewLoading,
		isFetching: isPreviewFetching,
		refetch: refetchPreview,
	} = useQuery( purchaseSiteTransferPreviewQuery( purchase.ID, targetSite.ID ) );
	const productTitle = getTitleForDisplay( purchase );
	const { mutate: transfer, isPending: isTransferring } = useMutation(
		withSnackbar( purchaseSiteTransferMutation( purchase.ID ), {
			success: sprintf(
				// translators: %1$s is a product name, e.g. "Business plan"; %2$s is a site name.
				__( '%1$s moved to %2$s.' ),
				productTitle,
				targetSite.name
			),
			error: ( error ) => {
				if ( getErrorCode( error ) === 'site_transfer_stale_preview' ) {
					// translators: Error shown when a subscription or site changed while the user was reviewing moving a subscription to another site.
					return __( 'Something changed since you started. Review the move again, then confirm.' );
				}
				return (
					error.message ||
					sprintf(
						// translators: %s is a product name, e.g. "Business plan".
						__( 'Failed to move %s. Try again.' ),
						productTitle
					)
				);
			},
		} )
	);
	// Null until the user changes it, so the default can follow the preview.
	const [ chosenSelection, setChosenSelection ] = useState< Set< number > | null >( null );

	// Once per site picked, so reloading the preview doesn't count the pick again.
	const reportedBlockedSiteId = useRef< number | null >( null );
	useEffect( () => {
		if ( ! preview?.blockers.length || reportedBlockedSiteId.current === targetSite.ID ) {
			return;
		}
		reportedBlockedSiteId.current = targetSite.ID;
		recordTracksEvent( 'calypso_purchases_site_transfer_blocked_site_select', {
			product_slug: purchase.product_slug,
			target_blog_id: targetSite.ID,
			blocker_codes: preview.blockers.map( ( issue ) => issue.code ).join( ',' ),
		} );
	}, [ preview, targetSite.ID, purchase.product_slug, recordTracksEvent ] );

	if ( isPreviewLoading ) {
		return (
			<Card>
				<CardBody>
					<Stack gap="md" align="center" justify="flex-start">
						<Spinner />
						<Text>
							{
								// translators: Shown while checking which subscriptions can be moved to another site.
								__( 'Checking what can move…' )
							}
						</Text>
					</Stack>
				</CardBody>
			</Card>
		);
	}

	if ( ! preview ) {
		return (
			<Notice
				variant="error"
				title={ __( 'Failed to check whether this purchase can move' ) }
				actions={
					<>
						<NoticeActionButton variant="outline" onClick={ () => refetchPreview() }>
							{ __( 'Try again' ) }
						</NoticeActionButton>
						<NoticeActionButton variant="minimal" onClick={ onChangeSite }>
							{ __( 'Choose a different site' ) }
						</NoticeActionButton>
					</>
				}
			>
				{ previewError?.message }
			</Notice>
		);
	}

	const bundledDomainSubscriptionId = purchase.included_domain_purchase_id;
	const companions = getCompanionItems( preview, bundledDomainSubscriptionId );
	const selection =
		chosenSelection ?? getDefaultSelection( companions, bundledDomainSubscriptionId );
	const warnings = [
		...( preview.primary?.type === 'domain' && targetSite.plan?.is_free
			? [
					{
						code: 'target_has_no_paid_plan',
						message: __(
							'The target site doesn’t have a paid plan, so you won’t be able to set this domain as primary on the site.'
						),
					},
				]
			: [] ),
		...getVisibleWarnings( preview, companions, selection ),
	];
	const sourceName = purchase.site_slug || purchase.domain;

	const toggleCompanion = ( item: SiteTransferItem, isSelected: boolean ) => {
		const next = new Set( selection );
		for ( const id of item.subscription_ids ) {
			if ( isSelected ) {
				next.add( id );
			} else {
				next.delete( id );
			}
		}
		setChosenSelection( next );
	};

	const onConfirm = () => {
		const subscriptionIds = getSelectedSubscriptionIds( companions, selection );
		const trackingProps = {
			product_slug: purchase.product_slug,
			target_blog_id: targetSite.ID,
			companion_count: subscriptionIds.length,
		};

		recordTracksEvent( 'calypso_purchases_site_transfer_submit', trackingProps );

		transfer(
			{
				target_blog_id: targetSite.ID,
				state_token: preview.state_token,
				subscription_ids: subscriptionIds,
			},
			{
				onSuccess: () => {
					recordTracksEvent( 'calypso_purchases_site_transfer_success', trackingProps );
					navigate( {
						to: billingPurchaseRoute.fullPath,
						// The site-level purchase pages carry the site in the URL, and it has changed.
						params: ( prev: Record< string, unknown > ) =>
							Object.assign(
								{},
								prev,
								{ purchaseId: purchase.ID },
								'siteSlug' in prev ? { siteSlug: targetSite.slug } : {}
							),
					} );
				},
				onError: ( error ) => {
					const code = getErrorCode( error );
					recordTracksEvent( 'calypso_purchases_site_transfer_error', {
						...trackingProps,
						error_code: code,
					} );

					if ( code === 'site_transfer_stale_preview' ) {
						refetchPreview();
					}
				},
			}
		);
	};

	return (
		<Stack direction="column" gap="xl">
			<Card>
				<CardBody>
					<Stack direction="column" gap="xl">
						<SectionHeader
							title={
								// translators: Heading for a summary of the subscriptions about to be moved to another site.
								__( 'Review the move' )
							}
							level={ 3 }
						/>
						<Stack gap="2xl" align="flex-start" justify="flex-start" wrap="wrap">
							<SiteSummary
								label={
									// translators: Label above the name of the site a subscription is being moved away from.
									_x( 'From', 'subscription site transfer' )
								}
							>
								<Text variant="heading-md">{ sourceName }</Text>
							</SiteSummary>
							<SiteSummary
								label={
									// translators: Label above the name of the site a subscription is being moved to.
									_x( 'To', 'subscription site transfer' )
								}
							>
								<Stack gap="sm" align="center" justify="flex-start">
									<SiteIcon site={ targetSite } size={ 24 } />
									<Stack direction="column">
										<Text variant="heading-md">{ targetSite.name }</Text>
										<Text tone="muted">{ getSiteDisplayUrl( targetSite ) }</Text>
									</Stack>
								</Stack>
							</SiteSummary>
						</Stack>
						<Stack direction="column" gap="sm">
							<Heading level={ 4 } variant="heading-md">
								{
									// translators: Heading for the list of subscriptions that will be moved to another site.
									__( 'What moves' )
								}
							</Heading>
							<ul className="move-purchase__product-list">
								{ ( preview.primary?.product_names ?? [ productTitle ] ).map( ( name ) => (
									<li key={ name }>{ name }</li>
								) ) }
							</ul>
							<Text tone="muted">{ getMoveDescription( purchase, preview ) }</Text>
						</Stack>
						{ companions.length > 0 && (
							<Stack direction="column" gap="md">
								<Stack direction="column" gap="xs">
									<Heading level={ 4 } variant="heading-md">
										{
											// translators: Heading for optional domains that can be moved to another site along with a plan.
											__( 'Move domains too' )
										}
									</Heading>
									<Text tone="muted">
										{ __( 'Domains you don’t select stay on the current site.' ) }
									</Text>
								</Stack>
								{ companions.map( ( item ) => (
									<CheckboxControl
										key={ item.subscription_ids[ 0 ] }
										label={ item.label }
										help={ getCompanionHelp(
											item,
											isBundledItem( item, bundledDomainSubscriptionId )
										) }
										checked={ ! item.blocker && isItemSelected( item, selection ) }
										disabled={ !! item.blocker || isTransferring || ! preview.can_transfer }
										onChange={ ( isSelected ) => toggleCompanion( item, isSelected ) }
									/>
								) ) }
							</Stack>
						) }
					</Stack>
				</CardBody>
			</Card>
			{ preview.blockers.length > 0 && (
				<Notice
					variant="error"
					title={ sprintf(
						// translators: %1$s is a product name, e.g. "Business plan"; %2$s is a site name.
						__( '%1$s can’t move to %2$s' ),
						productTitle,
						targetSite.name
					) }
					actions={
						shouldOfferSiteTransferHelp( preview.blockers ) && (
							<SiteTransferHelpButton
								purchase={ purchase }
								targetSite={ targetSite }
								blockers={ preview.blockers }
							/>
						)
					}
				>
					<Stack direction="column" gap="sm">
						<IssueList issues={ preview.blockers } />
						{ helpText && shouldOfferSiteTransferHelp( preview.blockers ) && (
							<Text render={ <p /> }>{ helpText }</Text>
						) }
					</Stack>
				</Notice>
			) }
			{ preview.blockers.length === 0 && warnings.length > 0 && (
				<Notice
					variant="warning"
					title={
						// translators: Heading for warnings shown before moving a subscription to another site.
						__( 'Before you move' )
					}
				>
					<IssueList issues={ warnings } />
				</Notice>
			) }
			<ButtonStack justify="flex-end">
				<Button
					__next40pxDefaultSize
					variant="tertiary"
					disabled={ isTransferring }
					onClick={ onChangeSite }
				>
					{ __( 'Choose a different site' ) }
				</Button>
				<Button
					__next40pxDefaultSize
					variant="primary"
					isBusy={ isTransferring }
					disabled={ ! preview.can_transfer || isTransferring || isPreviewFetching }
					onClick={ onConfirm }
				>
					{ sprintf(
						// translators: Button that moves a subscription, such as a plan or domain, to another site. %s is the name of the site it moves to.
						_x( 'Move to %s', 'subscription site transfer' ),
						targetSite.name
					) }
				</Button>
			</ButtonStack>
		</Stack>
	);
}
