import { wpcomGiftClaimQuery } from '@automattic/api-queries';
import page from '@automattic/calypso-router';
import { localizeUrl } from '@automattic/i18n-utils';
import { Step } from '@automattic/onboarding';
import { useQuery } from '@tanstack/react-query';
import {
	Button,
	__experimentalHeading as Heading,
	__experimentalText as Text,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { Icon, check } from '@wordpress/icons';
import { useTranslate } from 'i18n-calypso';
import { useEffect } from 'react';
import DocumentHead from 'calypso/components/data/document-head';
import Loading from 'calypso/components/loading';
import Main from 'calypso/components/main';
import PageViewTracker from 'calypso/lib/analytics/page-view-tracker';
import { createAccountUrl, login } from 'calypso/lib/paths';
import { useDispatch, useSelector } from 'calypso/state';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';
import { hideMasterbar, showMasterbar } from 'calypso/state/ui/actions';
import GiftClaimChooseSite from './choose-site';
import { getGiftClaimPath } from './claim-path';
import type { WpcomGiftClaim } from '@automattic/api-core';

import './style.scss';

function GiftClaimNotFound() {
	const translate = useTranslate();

	return (
		<VStack className="gift-claim__status" spacing={ 5 } alignment="center">
			<Heading className="wp-brand-font" level={ 1 } size={ 40 } weight={ 400 } align="center">
				{ translate( 'We couldn’t find this gift.' ) }
			</Heading>
			<Text as="p" size={ 18 } align="center">
				{ translate( 'The link may be incomplete. Try opening it again from your gift email.' ) }
			</Text>
		</VStack>
	);
}

function GiftClaimClaimed( { gift, loginUrl }: { gift: WpcomGiftClaim; loginUrl: string } ) {
	const translate = useTranslate();
	const isLoggedIn = useSelector( isUserLoggedIn );
	const args = { productName: gift.product_name, buyerName: gift.buyer_name };

	return (
		<VStack className="gift-claim__status" spacing={ 8 } alignment="center">
			<VStack spacing={ 5 } alignment="center">
				<span className="gift-claim__claimed-icon">
					<Icon icon={ check } />
				</span>
				<Heading className="wp-brand-font" level={ 1 } size={ 40 } weight={ 400 } align="center">
					{ translate( 'This gift has already been claimed' ) }
				</Heading>
				<Text as="p" size={ 18 } align="center">
					{ isLoggedIn
						? translate(
								'The %(productName)s plan from %(buyerName)s is already active on a site.',
								{ args }
							)
						: translate(
								'The %(productName)s plan from %(buyerName)s is already active on a site. If that was you, log in to see it.',
								{ args }
							) }
				</Text>
			</VStack>
			{ isLoggedIn ? (
				<Button __next40pxDefaultSize variant="secondary" href="/sites">
					{ translate( 'Go to your sites' ) }
				</Button>
			) : (
				<Button __next40pxDefaultSize variant="secondary" href={ loginUrl }>
					{ translate( 'Log in' ) }
				</Button>
			) }
			<Button variant="link" href={ localizeUrl( 'https://wordpress.com/help/contact' ) }>
				{ translate( 'Contact support' ) }
			</Button>
		</VStack>
	);
}

export default function GiftClaim( {
	blogId = 0,
	claimKey = '',
}: {
	blogId?: number;
	claimKey?: string;
} ) {
	const translate = useTranslate();
	const dispatch = useDispatch();
	const isLoggedIn = useSelector( isUserLoggedIn );
	const { data, isLoading, isError } = useQuery( wpcomGiftClaimQuery( blogId, claimKey ) );

	useEffect( () => {
		dispatch( hideMasterbar() );
		return () => {
			dispatch( showMasterbar() );
		};
	}, [ dispatch ] );
	const gift = isError ? undefined : data;
	const claimPath = getGiftClaimPath( { blogId, claimKey } );

	let signupUrl: string | undefined;
	if ( gift && ! gift.is_claimed && ! isLoggedIn ) {
		const baseUrl = createAccountUrl( {
			redirectTo: encodeURIComponent( claimPath ),
			ref: 'gift-claim',
		} );
		signupUrl = gift.recipient_email
			? `${ baseUrl }&email_address=${ encodeURIComponent( gift.recipient_email ) }`
			: baseUrl;
	}

	useEffect( () => {
		if ( signupUrl ) {
			page.replace( signupUrl );
		}
	}, [ signupUrl ] );

	let content = <GiftClaimNotFound />;
	if ( isLoading || signupUrl ) {
		content = <Loading />;
	} else if ( gift?.is_claimed ) {
		content = <GiftClaimClaimed gift={ gift } loginUrl={ login( { redirectTo: claimPath } ) } />;
	} else if ( gift ) {
		content = <GiftClaimChooseSite gift={ gift } blogId={ blogId } claimKey={ claimKey } />;
	}

	return (
		<>
			<Step.TopBar
				rightElement={
					<Button variant="link" href={ localizeUrl( 'https://wordpress.com/help/contact' ) }>
						{ translate( 'Need help?' ) }
					</Button>
				}
			/>
			<Main className="gift-claim">
				<DocumentHead title={ translate( 'Claim your gift' ) } />
				<PageViewTracker path="/checkout/gift/claim/:blog_id/:key" title="Gift Claim" />
				{ content }
			</Main>
		</>
	);
}
