import { isWpError } from '@automattic/api-core';
import {
	claimWpcomGiftMutation,
	sitesQuery,
	sitesQueryKey,
	wpcomGiftClaimQuery,
} from '@automattic/api-queries';
import { Site as SiteStore } from '@automattic/data-stores';
import { formatCurrency } from '@automattic/number-formatters';
import { createSite } from '@automattic/onboarding';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
	Button,
	__experimentalHeading as Heading,
	__experimentalHStack as HStack,
	Notice,
	RadioControl,
	TextControl,
	__experimentalText as Text,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { Icon, check } from '@wordpress/icons';
import { useTranslate } from 'i18n-calypso';
import { useMemo, useState } from 'react';
import Loading from 'calypso/components/loading';
import { login } from 'calypso/lib/paths';
import { useDispatch, useSelector } from 'calypso/state';
import { getCurrentUserCurrencyCode } from 'calypso/state/currency-code/selectors';
import { redirectToLogout } from 'calypso/state/current-user/actions';
import { getCurrentUserEmail, getCurrentUserId } from 'calypso/state/current-user/selectors';
import { GiftBanner } from './gift-attached-notice';
import type { Site, WpcomGiftClaim } from '@automattic/api-core';

const NEW_SITE = 'new';

type TargetSite = { ID: number; slug: string };
type CreatedSite = TargetSite & { name: string };

function getSitesThatCanTakeGift( sites: Site[], userId: number | null | undefined ): Site[] {
	return sites
		.filter(
			( site ) =>
				userId !== null &&
				userId !== undefined &&
				site.site_owner === userId &&
				site.capabilities?.manage_options &&
				site.plan?.is_free &&
				! site.is_wpcom_atomic &&
				! site.jetpack &&
				! site.is_wpcom_staging_site &&
				! site.is_deleted &&
				! site.is_a4a_dev_site &&
				! site.options?.is_domain_only &&
				! site.options?.is_wpforteams_site
		)
		.sort( ( a, b ) => a.slug.localeCompare( b.slug ) );
}

function getErrorCode( error: unknown ) {
	if ( ! isWpError( error ) ) {
		return undefined;
	}
	return typeof error.code === 'string' ? error.code : error.error;
}

function isGoneErrorCode( code?: string ) {
	return code === 'gift_already_claimed' || code === 'gift_not_found';
}

function GiftClaimError( { error, isNewSite }: { error: unknown; isNewSite: boolean } ) {
	const translate = useTranslate();
	const code = getErrorCode( error );

	if ( isGoneErrorCode( code ) ) {
		return null;
	}

	let message = translate( 'We couldn’t apply your gift. Please try again.' );
	if ( code === 'gift_target_has_plan' && ! isNewSite ) {
		message = translate( 'That site already has a plan. Choose another site.' );
	} else if ( code === 'gift_target_unavailable' && ! isNewSite ) {
		message = translate( 'The gift can’t go on that site. Choose another site.' );
	} else if ( code === 'gift_claim_in_progress' ) {
		message = translate( 'This gift is already being claimed. Try again in a few minutes.' );
	}

	return (
		<Notice status="error" isDismissible={ false }>
			{ message }
		</Notice>
	);
}

function GiftClaimCreateSiteError( { error }: { error: unknown } ) {
	const translate = useTranslate();
	const code = getErrorCode( error );
	const isNameError = code?.startsWith( 'blog_name_' ) || code === 'blog_title_invalid';

	return (
		<Notice status="error" isDismissible={ false }>
			{ isNameError
				? translate( 'That name can’t be used. Try another one.' )
				: translate( 'We couldn’t create your site. Please try again.' ) }
		</Notice>
	);
}

export default function GiftClaimChooseSite( {
	gift,
	blogId,
	claimKey,
}: {
	gift: WpcomGiftClaim;
	blogId: number;
	claimKey: string;
} ) {
	const translate = useTranslate();
	const dispatch = useDispatch();
	const queryClient = useQueryClient();
	const userId = useSelector( getCurrentUserId );
	const email = useSelector( getCurrentUserEmail );
	const currencyCode = useSelector( getCurrentUserCurrencyCode );
	const { data: allSites, isLoading: isLoadingSites } = useQuery( sitesQuery() );
	const [ selectedOption, setSelectedOption ] = useState( NEW_SITE );
	const [ siteName, setSiteName ] = useState( '' );
	const [ createdSite, setCreatedSite ] = useState< CreatedSite >();
	const newSiteName = siteName.trim();
	const reusableSite = createdSite?.name === newSiteName ? createdSite : undefined;
	const sites = useMemo(
		() =>
			getSitesThatCanTakeGift( allSites ?? [], userId ).filter(
				( site ) => site.ID !== reusableSite?.ID
			),
		[ allSites, reusableSite?.ID, userId ]
	);
	const {
		mutate: createNewSite,
		isPending: isCreating,
		error: createError,
		reset: resetCreate,
	} = useMutation( {
		mutationFn: async ( title: string ): Promise< CreatedSite > => {
			const site = await createSite(
				'gift-claim',
				'',
				SiteStore.Visibility.PublicNotIndexed,
				title,
				'',
				false,
				null
			);
			if ( ! site?.siteId ) {
				throw new Error( 'The site was not created.' );
			}
			return { ID: site.siteId, slug: site.siteSlug, name: title };
		},
	} );
	const {
		mutate: claimGift,
		isPending,
		isSuccess,
		error,
		reset,
	} = useMutation( claimWpcomGiftMutation( blogId, claimKey ) );

	const productName = gift.product_name;
	const strong = <strong />;
	const isNewSite = selectedOption === NEW_SITE;
	const selectedSite = sites.find( ( site ) => String( site.ID ) === selectedOption );
	const isBusy = isCreating || isPending || isSuccess;

	const switchAccount = () => {
		dispatch( redirectToLogout( login( { redirectTo: window.location.href } ) ) );
	};

	const claimOnto = ( site: TargetSite ) => {
		claimGift( site.ID, {
			onSuccess: () => {
				queryClient.invalidateQueries( { queryKey: sitesQueryKey, refetchType: 'none' } );
				queryClient.invalidateQueries( {
					queryKey: wpcomGiftClaimQuery( blogId, claimKey ).queryKey,
					refetchType: 'none',
				} );
				window.location.assign( `/home/${ site.slug || site.ID }` );
			},
			onError: ( claimError ) => {
				if ( isGoneErrorCode( getErrorCode( claimError ) ) ) {
					queryClient.invalidateQueries( {
						queryKey: wpcomGiftClaimQuery( blogId, claimKey ).queryKey,
					} );
				}
			},
		} );
	};

	const applyGift = () => {
		if ( ! isNewSite ) {
			if ( selectedSite ) {
				claimOnto( selectedSite );
			}
			return;
		}
		if ( reusableSite ) {
			claimOnto( reusableSite );
			return;
		}
		createNewSite( newSiteName, {
			onSuccess: ( site ) => {
				setCreatedSite( site );
				claimOnto( site );
			},
		} );
	};

	if ( isLoadingSites ) {
		return <Loading />;
	}

	return (
		<VStack className="gift-claim__choose-site" spacing={ 6 }>
			<GiftBanner>
				{ translate(
					'{{strong}}Gift ready:{{/strong}} %(productName)s, 1 year from %(buyerName)s',
					{
						args: { productName, buyerName: gift.buyer_name },
						components: { strong },
						comment:
							'%(productName)s is a plan name, like "WordPress.com Premium"; %(buyerName)s is who bought the gift.',
					}
				) }
			</GiftBanner>
			<VStack spacing={ 3 }>
				<Heading className="wp-brand-font" level={ 1 } size={ 40 } weight={ 400 } align="center">
					{ translate( 'Where should your gift go?' ) }
				</Heading>
				<Text as="p" size={ 14 } align="center">
					{ translate(
						'Logged in as {{strong}}%(email)s{{/strong}}. Not you? {{button}}Switch account{{/button}}',
						{
							args: { email: email ?? '' },
							components: {
								strong,
								button: <Button variant="link" onClick={ switchAccount } />,
							},
						}
					) }
				</Text>
			</VStack>
			<VStack spacing={ 4 }>
				<RadioControl
					className="gift-claim__sites"
					label={ translate( 'Choose a site' ) }
					hideLabelFromVision
					disabled={ isBusy }
					selected={ selectedOption }
					options={ [
						{
							label: translate( 'Start a new site' ),
							value: NEW_SITE,
							description: translate( 'Begin fresh. Give your site a name to get started.' ),
						},
						...sites.map( ( site ) => ( {
							label: site.slug,
							value: String( site.ID ),
							description: translate( 'Free plan today. The gift upgrades it to %(productName)s.', {
								args: { productName },
								textOnly: true,
								comment: '%(productName)s is a plan name, like "WordPress.com Premium".',
							} ),
						} ) ),
					] }
					onChange={ ( value ) => {
						setSelectedOption( value );
						reset();
						resetCreate();
					} }
				/>
				{ isNewSite && (
					<TextControl
						__next40pxDefaultSize
						label={ translate( 'Site name' ) }
						value={ siteName }
						maxLength={ 100 }
						disabled={ isBusy }
						onChange={ ( value ) => {
							setSiteName( value );
							reset();
							resetCreate();
						} }
					/>
				) }
			</VStack>
			<VStack as="ul" className="gift-claim__checklist" spacing={ 2 }>
				{ [
					translate( '%(productName)s plan, active for one year', {
						args: { productName },
						comment: '%(productName)s is a plan name, like "WordPress.com Premium".',
					} ),
					translate( 'Free custom domain name for the first year' ),
					translate( 'No card needed, and it won’t renew by itself' ),
				].map( ( item, index ) => (
					<HStack as="li" key={ index } justify="flex-start" alignment="top" spacing={ 2 }>
						<Icon icon={ check } />
						<Text size={ 14 }>{ item }</Text>
					</HStack>
				) ) }
			</VStack>
			<HStack className="gift-claim__due-today">
				<Text size={ 16 }>{ translate( 'Due today' ) }</Text>
				<Text size={ 16 } weight={ 600 }>
					{ formatCurrency( 0, currencyCode ?? 'USD', { stripZeros: true } ) }
				</Text>
			</HStack>
			{ !! createError && <GiftClaimCreateSiteError error={ createError } /> }
			{ !! error && <GiftClaimError error={ error } isNewSite={ isNewSite } /> }
			<Button
				className="gift-claim__apply"
				__next40pxDefaultSize
				variant="primary"
				disabled={ ( isNewSite ? ! newSiteName : ! selectedSite ) || isBusy }
				isBusy={ isBusy }
				onClick={ applyGift }
			>
				{ translate( 'Apply gift' ) }
			</Button>
		</VStack>
	);
}
