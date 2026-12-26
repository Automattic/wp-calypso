import { wpcomGiftClaimQuery } from '@automattic/api-queries';
import { Step } from '@automattic/onboarding';
import { useQuery } from '@tanstack/react-query';
import { useTranslate, type TranslateResult } from 'i18n-calypso';
import { useEffect, type ReactNode } from 'react';
import giftClaimImage from 'calypso/assets/images/gifting/gift-claim.webp';
import { useLoginContext } from 'calypso/login/login-context';
import OneLoginFooter from 'calypso/login/wp-login/components/one-login-footer';
import OneLoginLayout from 'calypso/login/wp-login/components/one-login-layout';

import './style.scss';

interface GiftSignupLayoutProps {
	blogId: number;
	claimKey: string;
	defaultHeaderText: TranslateResult;
	defaultSubHeaderText?: {
		primary?: TranslateResult | null;
		secondary?: TranslateResult | null;
	};
	loginUrl?: string;
	noThanksRedirectUrl?: string;
	linkLogoToHome?: boolean;
	children: ReactNode;
}

export default function GiftSignupLayout( {
	blogId,
	claimKey,
	defaultHeaderText,
	defaultSubHeaderText,
	loginUrl,
	noThanksRedirectUrl,
	linkLogoToHome,
	children,
}: GiftSignupLayoutProps ) {
	const translate = useTranslate();
	const { setHeaders } = useLoginContext();
	const { data, isLoading } = useQuery( wpcomGiftClaimQuery( blogId, claimKey ) );
	const gift = data?.is_claimed ? undefined : data;
	const showGiftLayout = Boolean( gift );

	let heading = defaultHeaderText;
	let subHeading = defaultSubHeaderText?.primary;
	let subHeadingSecondary = defaultSubHeaderText?.secondary;

	if ( gift ) {
		heading = translate( '%(buyerName)s gifted you a website', {
			args: { buyerName: gift.buyer_name },
		} );
		subHeading = translate( 'Create your free account to unwrap a year of %(productName)s.', {
			args: { productName: gift.product_name },
			comment: '%(productName)s is a plan name, like "WordPress.com Premium".',
		} );
		subHeadingSecondary = defaultSubHeaderText?.primary;
	}

	useEffect( () => {
		if ( ! isLoading ) {
			setHeaders( {
				heading,
				subHeading,
				subHeadingSecondary,
			} );
		}
	}, [ isLoading, setHeaders, heading, subHeading, subHeadingSecondary ] );

	if ( isLoading ) {
		return <Step.Loading />;
	}

	return (
		<OneLoginLayout
			isJetpack={ false }
			isSectionSignup
			loginUrl={ loginUrl }
			noThanksRedirectUrl={ noThanksRedirectUrl }
			linkLogoToHome={ linkLogoToHome }
			showLogo={ ! showGiftLayout }
			signupLinkMobileOnly={ showGiftLayout }
			notice={
				showGiftLayout ? (
					<img className="gift-claim__signup-mobile-image" alt="" src={ giftClaimImage } />
				) : undefined
			}
			sidePanel={
				showGiftLayout ? (
					<img className="gift-claim__signup-panel-image" alt="" src={ giftClaimImage } />
				) : undefined
			}
		>
			{ children }
			{ showGiftLayout && loginUrl && (
				<OneLoginFooter>
					<p className="one-login__footer-signup">
						{ translate( 'Have an account? {{a}}Log in{{/a}}', {
							components: {
								// eslint-disable-next-line jsx-a11y/anchor-has-content
								a: <a href={ loginUrl } rel="external" />,
							},
						} ) }
					</p>
				</OneLoginFooter>
			) }
		</OneLoginLayout>
	);
}
