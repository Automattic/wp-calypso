import { HostingFeatures } from '@automattic/api-core';
import {
	siteEdgeCacheStatusQuery,
	siteEdgeCacheStatusMutation,
	siteEdgeCacheClearMutation,
	siteEdgeCacheLastClearedTimestampQuery,
	siteObjectCacheClearMutation,
	siteObjectCacheLastClearedTimestampQuery,
	siteBySlugQuery,
} from '@automattic/api-queries';
import { useQuery, useSuspenseQuery, useMutation } from '@tanstack/react-query';
import { __experimentalText as Text, Button } from '@wordpress/components';
import { DataForm } from '@wordpress/dataviews';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useEffect, useState } from 'react';
import Breadcrumbs from '../../../../../../app/breadcrumbs';
import { NavigationBlocker } from '../../../../../../app/navigation-blocker';
import { withSnackbar } from '../../../../../../app/snackbars/with-snackbar';
import { ActionList } from '../../../../../../components/action-list';
import { ButtonStack } from '../../../../../../components/button-stack';
import { Card, CardBody } from '../../../../../../components/card';
import { Infotip } from '../../../../../../components/infotip';
import InlineSupportLink from '../../../../../../components/inline-support-link';
import Notice from '../../../../../../components/notice';
import { PageHeader } from '../../../../../../components/page-header';
import PageLayout from '../../../../../../components/page-layout';
import RouterLink from '../../../../../../components/router-link';
import { isEdgeCacheAvailable as getIsEdgeCacheAvailable } from '../../../../../../sites/caching/utils';
import HostingFeatureGatedWithCallout from '../../../../../../sites/hosting-features/components/hosting-feature-gated-with-callout';
import { hasHostingFeature, hasPlanFeature } from '../../../../../../utils/site-features';
import { getSitePlanDisplayName } from '../../../../../../utils/site-plan';
import type { Field } from '@wordpress/dataviews';

type CachingFormData = {
	active: boolean;
};

const fields: Field< CachingFormData >[] = [
	{
		id: 'active',
		label: __( 'Enable global edge caching for faster content delivery' ),
		Edit: 'checkbox',
	},
];

const form = {
	layout: { type: 'regular' as const },
	fields: [ 'active' ],
};

function CacheTitle( { title, rateLimitReason }: { title: string; rateLimitReason?: string } ) {
	return (
		<Stack gap="xs" align="center" render={ <span /> }>
			{ title }
			{ rateLimitReason && <Infotip>{ rateLimitReason }</Infotip> }
		</Stack>
	);
}

export default function SiteSettingsCachingScreen( { siteSlug }: { siteSlug: string } ) {
	const { data: site } = useSuspenseQuery( siteBySlugQuery( siteSlug ) );
	const canView = hasHostingFeature( site, HostingFeatures.CACHING );

	const { data: isEdgeCacheActive } = useQuery( {
		...siteEdgeCacheStatusQuery( site.ID ),
		enabled: canView,
	} );

	const { data: lastEdgeCacheClearedTimestamp = 0 } = useQuery( {
		...siteEdgeCacheLastClearedTimestampQuery( site.ID ),
		enabled: canView,
	} );

	const { data: lastObjectCacheClearedTimestamp = 0 } = useQuery( {
		...siteObjectCacheLastClearedTimestampQuery( site.ID ),
		enabled: canView,
	} );

	const isEdgeCacheAvailable = site && getIsEdgeCacheAvailable( site );
	const isEdgeCacheEnabled = isEdgeCacheAvailable && isEdgeCacheActive;

	const [ formData, setFormData ] = useState< CachingFormData >( {
		active: isEdgeCacheEnabled ?? false,
	} );

	const edgeCacheStatusMutation = useMutation(
		withSnackbar( siteEdgeCacheStatusMutation( site.ID ), {
			success: formData.active
				? __( 'Global edge cache enabled.' )
				: __( 'Global edge cache disabled.' ),
			error: __( 'Failed to save global edge cache settings.' ),
		} )
	);
	const edgeCacheClearMutation = useMutation(
		withSnackbar( siteEdgeCacheClearMutation( site.ID ), {
			success: __( 'Global edge cache cleared.' ),
			error: __( 'Failed to clear global edge cache.' ),
		} )
	);
	const objectCacheClearMutation = useMutation(
		withSnackbar( siteObjectCacheClearMutation( site.ID ), {
			success: __( 'Object cache cleared.' ),
			error: __( 'Failed to clear object cache.' ),
		} )
	);

	const isDirty = isEdgeCacheEnabled !== formData.active;
	const { isPending } = edgeCacheStatusMutation;

	const handleUpdateEdgeCacheStatus = ( e: React.FormEvent ) => {
		e.preventDefault();
		edgeCacheStatusMutation.mutate( formData.active );
	};

	const handleClearEdgeCache = () => {
		edgeCacheClearMutation.mutate( undefined );
	};

	const handleClearObjectCache = () => {
		objectCacheClearMutation.mutate( 'Manually clearing again.' );
	};

	const [ isClearingAllCaches, setIsClearingAllCaches ] = useState( false );

	useEffect( () => {
		if ( ! edgeCacheClearMutation.isPending && ! objectCacheClearMutation.isPending ) {
			setIsClearingAllCaches( false );
		}
	}, [ edgeCacheClearMutation.isPending, objectCacheClearMutation.isPending ] );

	const handleClearAllCaches = () => {
		if ( isEdgeCacheEnabled ) {
			handleClearEdgeCache();
		}
		handleClearObjectCache();

		setIsClearingAllCaches( true );
	};

	const renderForm = () => {
		if ( ! isEdgeCacheAvailable ) {
			return (
				<Notice>
					<Stack direction="column" gap="sm">
						<Text as="p">
							{ __(
								'Faster content delivery with global edge caching is available for public sites.'
							) }
						</Text>
						<Text as="p">
							{ createInterpolateElement( __( '<a>Review site visibility settings</a>.' ), {
								a: <RouterLink to={ `/sites/${ siteSlug }/settings/site-visibility` } />,
							} ) }
						</Text>
					</Stack>
				</Notice>
			);
		}

		return (
			<Card>
				<CardBody>
					<form onSubmit={ handleUpdateEdgeCacheStatus }>
						<Stack direction="column" gap="lg">
							<NavigationBlocker shouldBlock={ isDirty } />
							<DataForm< CachingFormData >
								data={ formData }
								fields={ fields }
								form={ form }
								onChange={ ( edits: Partial< CachingFormData > ) => {
									setFormData( ( data ) => ( { ...data, ...edits } ) );
								} }
							/>

							<ButtonStack justify="flex-start">
								<Button
									variant="primary"
									type="submit"
									isBusy={ isPending }
									disabled={ isPending || ! isDirty }
								>
									{ __( 'Save' ) }
								</Button>
							</ButtonStack>
						</Stack>
					</form>
				</CardBody>
			</Card>
		);
	};

	const renderActions = () => {
		const ONE_MINUTE_IN_MILLISECONDS = 60 * 1000;

		const isClearingEdgeCacheRateLimited =
			lastEdgeCacheClearedTimestamp > Date.now() - ONE_MINUTE_IN_MILLISECONDS;
		const isClearingObjectCacheRateLimited =
			lastObjectCacheClearedTimestamp > Date.now() - ONE_MINUTE_IN_MILLISECONDS;
		const isClearingAllCachesRateLimited =
			isClearingEdgeCacheRateLimited && isClearingObjectCacheRateLimited;

		return (
			<Stack direction="column" gap="lg">
				<ActionList
					title={ __( 'Clear caches' ) }
					description={ __( 'Clearing the cache may temporarily make your site less responsive.' ) }
				>
					<ActionList.ActionItem
						title={
							<CacheTitle
								title={ __( 'Global edge cache' ) }
								rateLimitReason={
									isClearingEdgeCacheRateLimited
										? __(
												'You cleared the global edge cache recently. Please wait a minute and try again.'
											)
										: undefined
								}
							/>
						}
						description={ __( 'Edge caching enables faster content delivery.' ) }
						actions={
							<Button
								variant="secondary"
								size="compact"
								onClick={ handleClearEdgeCache }
								isBusy={ edgeCacheClearMutation.isPending && ! isClearingAllCaches }
								disabled={
									! isEdgeCacheEnabled ||
									edgeCacheClearMutation.isPending ||
									isClearingEdgeCacheRateLimited ||
									isClearingAllCaches
								}
								accessibleWhenDisabled
							>
								{ __( 'Clear' ) }
							</Button>
						}
					/>

					<ActionList.ActionItem
						title={
							<CacheTitle
								title={ __( 'Object cache' ) }
								rateLimitReason={
									isClearingObjectCacheRateLimited
										? __(
												'You cleared the object cache recently. Please wait a minute and try again.'
											)
										: undefined
								}
							/>
						}
						description={ __( 'Data is cached using Memcached to reduce database lookups.' ) }
						actions={
							<Button
								variant="secondary"
								size="compact"
								onClick={ handleClearObjectCache }
								isBusy={ objectCacheClearMutation.isPending && ! isClearingAllCaches }
								disabled={
									objectCacheClearMutation.isPending ||
									isClearingObjectCacheRateLimited ||
									isClearingAllCaches
								}
								accessibleWhenDisabled
							>
								{ __( 'Clear' ) }
							</Button>
						}
					/>
				</ActionList>
				<ActionList>
					<ActionList.ActionItem
						title={
							<CacheTitle
								title={ __( 'Clear all caches' ) }
								rateLimitReason={
									isClearingAllCachesRateLimited
										? __( 'You cleared all caches recently. Please wait a minute and try again.' )
										: undefined
								}
							/>
						}
						actions={
							<Button
								variant="secondary"
								size="compact"
								onClick={ handleClearAllCaches }
								isBusy={ isClearingAllCaches }
								disabled={ isClearingAllCachesRateLimited || isClearingAllCaches }
								accessibleWhenDisabled
							>
								{ __( 'Clear all' ) }
							</Button>
						}
					/>
				</ActionList>
			</Stack>
		);
	};

	const description = hasPlanFeature( site, HostingFeatures.CACHING )
		? createInterpolateElement( __( 'Manage your site’s server-side caching. <learnMoreLink />' ), {
				learnMoreLink: <InlineSupportLink supportContext="hosting-edge-cache" />,
			} )
		: createInterpolateElement(
				sprintf(
					/* translators: %s: plan name. Eg. 'Personal' */
					__(
						'Caching is managed for you on the %s plan. The cache is cleared automatically as you make changes to your site. <learnMoreLink />'
					),
					getSitePlanDisplayName( site )
				),
				{
					learnMoreLink: <InlineSupportLink supportContext="hosting-edge-cache" />,
				}
			);

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					title={ __( 'Caching' ) }
					description={ description }
				/>
			}
		>
			<HostingFeatureGatedWithCallout
				site={ site }
				feature={ HostingFeatures.CACHING }
				upsellId="site-settings-caching"
			>
				{ renderForm() }
				{ renderActions() }
			</HostingFeatureGatedWithCallout>
		</PageLayout>
	);
}
