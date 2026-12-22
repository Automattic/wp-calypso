import { ConfettiAnimation } from '@automattic/site-launch-modals';
import { Button, Modal } from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { createInterpolateElement } from '@wordpress/element';
import { decodeEntities } from '@wordpress/html-entities';
import { __ } from '@wordpress/i18n';
import { IconButton, InputControl, InputLayout, Stack, Text } from '@wordpress/ui';
import { useState } from 'react';
import { SocialLogoData } from 'social-logos';
import type { ComponentProps, ReactElement, ReactNode } from 'react';

import './style.scss';

export interface CelebrationModalProps {
	siteName?: string;
	siteDomain: string;
	siteUrl?: string;
	preview?: ReactNode;
	hasCustomDomain: boolean;
	isPaidPlan: boolean;
	isBilledMonthly: boolean;
	upsellHref: string;
	onUpsellClick: () => void;
	onClose: () => void;
}

// `IconButton` renders its icon as an `<svg>` element, so it takes the logo's own SVG.
function getLogo( name: string ) {
	return SocialLogoData.find( ( logo ) => logo.name === name )?.svg as ReactElement<
		ComponentProps< 'svg' >
	>;
}

function getShareLinks( siteUrl: string ) {
	const url = encodeURIComponent( siteUrl );

	return [
		{
			icon: 'x',
			label: __( 'Share on X' ),
			href: `https://x.com/intent/post?url=${ url }`,
		},
		{
			icon: 'facebook',
			label: __( 'Share on Facebook' ),
			href: `https://www.facebook.com/sharer/sharer.php?u=${ url }`,
		},
		{
			icon: 'whatsapp',
			label: __( 'Share on WhatsApp' ),
			href: `https://api.whatsapp.com/send?text=${ url }`,
		},
	];
}

function Upsell( {
	hasCustomDomain,
	isPaidPlan,
	isBilledMonthly,
	upsellHref,
	onUpsellClick,
}: Pick<
	CelebrationModalProps,
	'hasCustomDomain' | 'isPaidPlan' | 'isBilledMonthly' | 'upsellHref' | 'onUpsellClick'
> ) {
	const isMobileViewport = useViewportMatch( 'small', '<' );

	if ( hasCustomDomain ) {
		return null;
	}

	let content;
	let buttonText;

	if ( ! isPaidPlan ) {
		content = createInterpolateElement(
			__(
				'Supercharge your website with a <strong>custom address</strong> that matches your blog, brand, or business.'
			),
			{ strong: <strong /> }
		);
		buttonText = __( 'Get your domain' );
	} else if ( isBilledMonthly ) {
		content = __(
			'Interested in a custom domain? It’s free for the first year when you switch to annual billing.'
		);
		buttonText = __( 'Get your domain' );
	} else {
		content = createInterpolateElement(
			__(
				'Your paid plan includes a domain name <strong>free for one year</strong>. Choose one that’s easy to remember and even easier to share.'
			),
			{ strong: <strong /> }
		);
		buttonText = __( 'Get your free domain' );
	}

	return (
		<Stack
			direction={ isMobileViewport ? 'column' : 'row' }
			gap="md"
			align={ isMobileViewport ? 'flex-start' : 'flex-end' }
		>
			<Text render={ <p /> } className="site-launch-celebration-modal__upsell-text">
				{ content }
			</Text>
			<Button __next40pxDefaultSize variant="primary" href={ upsellHref } onClick={ onUpsellClick }>
				{ buttonText }
			</Button>
		</Stack>
	);
}

export default function CelebrationModal( {
	siteName,
	siteDomain,
	siteUrl,
	preview,
	onClose,
	...upsellProps
}: CelebrationModalProps ) {
	const [ isCopied, setIsCopied ] = useState( false );

	const handleCopy = () => {
		navigator.clipboard.writeText( siteDomain );
		setIsCopied( true );
		setTimeout( () => setIsCopied( false ), 2000 );
	};

	return (
		<Modal
			className="site-launch-celebration-modal"
			title={ __( 'Your site is launched!' ) }
			size="medium"
			onRequestClose={ onClose }
		>
			<ConfettiAnimation />
			<Stack direction="column" gap="xl">
				<Text render={ <p /> }>
					{ __( 'Now you can head over to your site and share it with the world.' ) }
				</Text>
				<Stack className="site-launch-celebration-modal__summary" gap="lg" align="center">
					{ preview }
					<Stack direction="column" gap="sm" className="site-launch-celebration-modal__details">
						<Text variant="body-lg" className="site-launch-celebration-modal__site-name">
							{ decodeEntities( siteName || siteDomain ) }
						</Text>
						<InputControl
							label={ __( 'Site address' ) }
							hideLabelFromVision
							readOnly
							value={ siteDomain }
							suffix={
								<InputLayout.Slot padding="minimal">
									<Button variant="tertiary" size="compact" onClick={ handleCopy }>
										{ isCopied ? __( 'Copied!' ) : __( 'Copy link' ) }
									</Button>
								</InputLayout.Slot>
							}
						/>
					</Stack>
				</Stack>
				{ siteUrl && (
					<Stack gap="sm" justify="center" wrap="wrap">
						{ getShareLinks( siteUrl ).map( ( link ) => (
							<IconButton
								key={ link.icon }
								variant="outline"
								tone="neutral"
								label={ link.label }
								icon={ getLogo( link.icon ) }
								render={ <a href={ link.href } target="_blank" rel="noopener noreferrer" /> }
							/>
						) ) }
					</Stack>
				) }
				<Upsell { ...upsellProps } />
			</Stack>
		</Modal>
	);
}
